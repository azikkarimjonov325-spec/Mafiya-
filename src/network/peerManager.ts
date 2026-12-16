import Peer, { DataConnection, PeerOptions } from 'peerjs';
import { ClientToHostMessage, HostToClientMessage } from '../types/game';

export const ROOM_PREFIX = 'cardgame-';
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const PEER_OPTIONS: PeerOptions = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export class HostPeerNode {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>(); // peerId -> conn
  private pendingQueues = new Map<string, HostToClientMessage[]>(); // peerId -> buffered messages before conn.open
  private peerToPlayerId = new Map<string, string>(); // peerId -> playerId
  private destroyed = false;

  constructor(
    private roomCode: string,
    private handlers: {
      onReady: () => void;
      onClientMessage: (peerId: string, msg: ClientToHostMessage) => void;
      onClientDisconnect: (playerId: string) => void;
      onError: (errType: string) => void;
    }
  ) {}

  start() {
    const peerId = `${ROOM_PREFIX}${this.roomCode}`;
    this.peer = new Peer(peerId, PEER_OPTIONS);

    this.peer.on('open', () => {
      if (!this.destroyed) {
        this.handlers.onReady();
      }
    });

    this.peer.on('disconnected', () => {
      if (!this.destroyed && this.peer && !this.peer.destroyed) {
        try {
          this.peer.reconnect();
        } catch {
          // Ignore reconnect errors
        }
      }
    });

    this.peer.on('connection', (conn) => {
      // Enforce Star Topology limit: max 19 remote clients
      if (this.connections.size >= 19) {
        conn.on('open', () => {
          conn.send({ type: 'ERROR', code: 'ROOM_FULL' } satisfies HostToClientMessage);
          window.setTimeout(() => {
            try {
              conn.close();
            } catch {
              // Ignore
            }
          }, 250);
        });
        return;
      }

      this.connections.set(conn.peer, conn);
      this.pendingQueues.set(conn.peer, []);

      conn.on('open', () => {
        const queued = this.pendingQueues.get(conn.peer);
        if (queued && queued.length > 0) {
          for (const item of queued) {
            try {
              conn.send(item);
            } catch {
              // Ignore send error
            }
          }
          this.pendingQueues.set(conn.peer, []);
        }
      });

      conn.on('data', (raw) => {
        const msg = raw as ClientToHostMessage;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'JOIN') {
          this.peerToPlayerId.set(conn.peer, msg.player.id);
        }
        if (msg.type === 'PING') {
          this.sendToPeer(conn.peer, { type: 'PONG' });
          return;
        }
        this.handlers.onClientMessage(conn.peer, msg);
      });

      const handleDisconnect = () => {
        const pid = this.peerToPlayerId.get(conn.peer);
        this.connections.delete(conn.peer);
        this.pendingQueues.delete(conn.peer);
        this.peerToPlayerId.delete(conn.peer);
        if (pid) this.handlers.onClientDisconnect(pid);
      };

      conn.on('close', handleDisconnect);
      conn.on('error', handleDisconnect);
    });

    this.peer.on('error', (err) => {
      if (!this.destroyed) {
        this.handlers.onError(err?.type || err?.message || 'PEER_ERROR');
      }
    });
  }

  sendToPeer(peerId: string, msg: HostToClientMessage) {
    const conn = this.connections.get(peerId);
    if (!conn) return;
    if (conn.open) {
      try {
        conn.send(msg);
      } catch {
        // Ignore transient write error
      }
    } else {
      const queue = this.pendingQueues.get(peerId) || [];
      // Keep only the latest SYNC_STATE in queue so stale states don't pile up
      if (msg.type === 'SYNC_STATE') {
        const filtered: HostToClientMessage[] = queue.filter((m) => m.type !== 'SYNC_STATE');
        filtered.push(msg);
        this.pendingQueues.set(peerId, filtered);
      } else {
        queue.push(msg);
        this.pendingQueues.set(peerId, queue);
      }
    }
  }

  sendToPlayer(playerId: string, msg: HostToClientMessage) {
    for (const [peerId, pid] of this.peerToPlayerId.entries()) {
      if (pid === playerId) {
        this.sendToPeer(peerId, msg);
      }
    }
  }

  getConnectedPeerIds(): string[] {
    const result: string[] = [];
    for (const [peerId, conn] of this.connections.entries()) {
      if (conn.open) {
        result.push(peerId);
      }
    }
    return result;
  }

  isPeerOpen(peerId: string): boolean {
    const conn = this.connections.get(peerId);
    return Boolean(conn && conn.open && !this.destroyed);
  }

  getPeerBufferedAmount(peerId: string): number {
    const conn = this.connections.get(peerId);
    if (!conn) return 0;
    const dc = (conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
    return dc?.bufferedAmount ?? 0;
  }

  isDestroyed(): boolean {
    return this.destroyed;
  }

  destroy() {
    this.destroyed = true;
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    }
    this.connections.clear();
    this.pendingQueues.clear();
    this.peerToPlayerId.clear();
    try {
      this.peer?.destroy();
    } catch {
      // Ignore
    }
    this.peer = null;
  }
}

export class ClientPeerNode {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private pingTimer: number | null = null;
  private destroyed = false;

  constructor(
    private roomCode: string,
    private playerInfo: { id: string; name: string; avatarId: string },
    private handlers: {
      onConnected: () => void;
      onHostMessage: (msg: HostToClientMessage) => void;
      onDisconnected: () => void;
      onError: (errType: string) => void;
    }
  ) {}

  connect() {
    this.peer = new Peer(PEER_OPTIONS);
    let opened = false;

    const connectTimeout = window.setTimeout(() => {
      if (!opened && !this.destroyed) {
        this.handlers.onError('TIMEOUT');
      }
    }, 12000);

    this.peer.on('open', () => {
      if (this.destroyed || !this.peer) return;
      const targetId = `${ROOM_PREFIX}${this.roomCode.toUpperCase()}`;
      const conn = this.peer.connect(targetId, { reliable: true });
      this.conn = conn;

      conn.on('open', () => {
        if (this.destroyed) return;
        opened = true;
        window.clearTimeout(connectTimeout);
        this.handlers.onConnected();
        this.send({ type: 'JOIN', player: this.playerInfo });

        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'PING' });
        }, 5000);
      });

      conn.on('data', (raw) => {
        const msg = raw as HostToClientMessage;
        if (!msg || typeof msg !== 'object') return;
        this.handlers.onHostMessage(msg);
      });

      conn.on('close', () => {
        window.clearTimeout(connectTimeout);
        if (!this.destroyed) {
          this.handlers.onDisconnected();
        }
      });

      conn.on('error', () => {
        window.clearTimeout(connectTimeout);
        if (!this.destroyed) {
          this.handlers.onError('CONN_ERROR');
        }
      });
    });

    this.peer.on('error', (err) => {
      window.clearTimeout(connectTimeout);
      if (!this.destroyed) {
        this.handlers.onError(err?.type || 'PEER_ERROR');
      }
    });
  }

  send(msg: ClientToHostMessage) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // Ignore transient write error
      }
    }
  }

  destroy() {
    this.destroyed = true;
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    try {
      this.conn?.close();
    } catch {
      // Ignore
    }
    try {
      this.peer?.destroy();
    } catch {
      // Ignore
    }
    this.conn = null;
    this.peer = null;
  }
}
