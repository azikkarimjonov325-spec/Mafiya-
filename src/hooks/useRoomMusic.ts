import { useCallback, useEffect, useRef, useState } from 'react';
import { HostToClientMessage, RoomMusicState } from '../types/game';
import { HostPeerNode } from '../network/peerManager';

const MAX_MUSIC_BYTES = 15 * 1024 * 1024; // 15 MB
const CHUNK_SIZE = 16384; // 16 KB safe WebRTC DataChannel packet size

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

function inferAudioMime(file: File): string {
  if (file.type && file.type.startsWith('audio/')) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg') || lower.endsWith('.opus')) return 'audio/ogg';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return 'audio/mpeg';
}

function isAudioFile(file: File): boolean {
  if (file.type && (file.type.startsWith('audio/') || file.type === 'video/mp4')) return true;
  return /\.(mp3|m4a|aac|wav|ogg|opus|flac|webm)$/i.test(file.name);
}

function toUint8Array(raw: unknown): Uint8Array | null {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw)) {
    return new Uint8Array(raw);
  }
  return null;
}

export interface RoomMusicControls {
  musicState: RoomMusicState | null;
  downloadProgress: number; // 0..100
  isTrackReady: boolean;
  needsUnlock: boolean;
  localMuted: boolean;
  localVolume: number;
  musicError: 'TOO_LARGE' | 'INVALID_FILE' | null;
  selectHostMusic: (file: File) => Promise<void>;
  toggleHostMusicPlay: () => void;
  clearHostMusic: () => void;
  unlockAudio: () => void;
  toggleLocalMute: () => void;
  setLocalVolume: (vol: number) => void;
}

export function useRoomMusic(params: {
  inRoom: boolean;
  isHost: boolean;
  roomMusic: RoomMusicState | null;
  clockOffset: number;
  getHostPeer: () => HostPeerNode | null;
  onHostMusicStateChange: (next: RoomMusicState | null) => void;
  onRequestMusicFromHost: (trackId: string) => void;
}) {
  const {
    inRoom,
    isHost,
    roomMusic,
    clockOffset,
    getHostPeer,
    onHostMusicStateChange,
    onRequestMusicFromHost,
  } = params;

  const [downloadProgress, setDownloadProgress] = useState(0);
  const [loadedTrackId, setLoadedTrackId] = useState<string | null>(null);
  const [needsUnlock, setNeedsUnlock] = useState(false);
  const [localMuted, setLocalMuted] = useState(false);
  const [localVolume, setLocalVolumeState] = useState(0.45);
  const [musicError, setMusicError] = useState<'TOO_LARGE' | 'INVALID_FILE' | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const roomMusicRef = useRef<RoomMusicState | null>(roomMusic);
  const clockOffsetRef = useRef<number>(clockOffset);

  // Host chunk cache + streaming trackers
  const hostTrackRef = useRef<{
    trackId: string;
    name: string;
    mimeType: string;
    chunks: ArrayBuffer[];
  } | null>(null);
  const streamGenRef = useRef(0);
  const streamedPeersRef = useRef<Map<string, string>>(new Map()); // peerId -> trackId

  // Client incoming chunk accumulator
  const incomingRef = useRef<{
    trackId: string;
    totalChunks: number;
    mimeType: string;
    name: string;
    chunks: Map<number, Uint8Array>;
  } | null>(null);
  const requestedTrackIdRef = useRef<string | null>(null);

  useEffect(() => {
    roomMusicRef.current = roomMusic;
  }, [roomMusic]);

  useEffect(() => {
    clockOffsetRef.current = clockOffset;
  }, [clockOffset]);

  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.volume = localVolume;
      el.muted = localMuted;
      audioRef.current = el;
    }
    return audioRef.current;
  }, [localMuted, localVolume]);

  const clearLocalAudio = useCallback(() => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    loadedTrackIdRef.current = null;
    setLoadedTrackId(null);
    setDownloadProgress(0);
    setNeedsUnlock(false);
  }, []);

  const resetAllMusic = useCallback(() => {
    streamGenRef.current += 1;
    hostTrackRef.current = null;
    streamedPeersRef.current.clear();
    incomingRef.current = null;
    requestedTrackIdRef.current = null;
    setMusicError(null);
    clearLocalAudio();
  }, [clearLocalAudio]);

  // Cleanup when leaving room or unmounting
  useEffect(() => {
    if (!inRoom) {
      resetAllMusic();
    }
  }, [inRoom, resetAllMusic]);

  useEffect(() => {
    return () => {
      streamGenRef.current += 1;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  // Keep volume & mute applied to HTMLAudioElement
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = localVolume;
      audioRef.current.muted = localMuted;
    }
  }, [localVolume, localMuted]);

  const computeSyncedPosition = useCallback((state: RoomMusicState, duration: number): number => {
    let target = state.offsetSec;
    if (state.isPlaying) {
      const nowServer = Date.now() + clockOffsetRef.current;
      const elapsed = Math.max(0, (nowServer - state.updatedAt) / 1000);
      target += elapsed;
    }
    if (Number.isFinite(duration) && duration > 0) {
      target = target % duration;
    }
    return Math.max(0, target);
  }, []);

  const syncAudioPlayback = useCallback(
    async (forceSeek = false) => {
      const state = roomMusicRef.current;
      const audio = audioRef.current;
      if (!state || !audio || !audio.src || loadedTrackIdRef.current !== state.trackId) {
        return;
      }

      const targetPos = computeSyncedPosition(state, audio.duration);
      if (forceSeek || Math.abs(audio.currentTime - targetPos) > 1.8) {
        try {
          if (audio.readyState >= 1) {
            audio.currentTime = targetPos;
          }
        } catch {
          // Seek may fail before metadata loads; loadedmetadata listener handles it
        }
      }

      if (state.isPlaying) {
        try {
          await audio.play();
          setNeedsUnlock(false);
        } catch (err) {
          const name = (err as { name?: string })?.name;
          if (name === 'NotAllowedError') {
            setNeedsUnlock(true);
          }
        }
      } else {
        audio.pause();
        setNeedsUnlock(false);
      }
    },
    [computeSyncedPosition]
  );

  // Attach blob URL and bind metadata listener
  const attachBlobToAudio = useCallback(
    (blob: Blob, trackId: string) => {
      const audio = ensureAudioElement();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      loadedTrackIdRef.current = trackId;
      setLoadedTrackId(trackId);
      setDownloadProgress(100);

      audio.onloadedmetadata = () => {
        void syncAudioPlayback(true);
      };
      audio.src = url;
      audio.load();
      void syncAudioPlayback(true);
    },
    [ensureAudioElement, syncAudioPlayback]
  );

  // Stream chunks from Host to a specific connected peer with backpressure control
  const streamTrackToPeer = useCallback(
    async (peerId: string, trackId?: string) => {
      const hostPeer = getHostPeer();
      const cached = hostTrackRef.current;
      if (!hostPeer || !cached) return;
      if (trackId && cached.trackId !== trackId) return;
      if (streamedPeersRef.current.get(peerId) === cached.trackId) return;

      streamedPeersRef.current.set(peerId, cached.trackId);
      const gen = streamGenRef.current;
      const targetTrackId = cached.trackId;

      for (let i = 0; i < cached.chunks.length; i++) {
        if (
          gen !== streamGenRef.current ||
          hostPeer.isDestroyed() ||
          !hostPeer.isPeerOpen(peerId) ||
          hostTrackRef.current?.trackId !== targetTrackId
        ) {
          // Interrupted before finishing
          if (streamedPeersRef.current.get(peerId) === targetTrackId) {
            streamedPeersRef.current.delete(peerId);
          }
          return;
        }

        // Respect WebRTC DataChannel buffer so gameplay SYNC_STATE is never blocked
        let waitAttempts = 0;
        while (hostPeer.getPeerBufferedAmount(peerId) > 262144 && waitAttempts < 50) {
          await sleep(40);
          waitAttempts += 1;
          if (gen !== streamGenRef.current || hostPeer.isDestroyed() || !hostPeer.isPeerOpen(peerId)) {
            streamedPeersRef.current.delete(peerId);
            return;
          }
        }

        hostPeer.sendToPeer(peerId, {
          type: 'MUSIC_CHUNK',
          trackId: cached.trackId,
          index: i,
          totalChunks: cached.chunks.length,
          mimeType: cached.mimeType,
          name: cached.name,
          data: cached.chunks[i],
        });

        // Pacing every 4 chunks keeps WebRTC channel smooth on mobile
        if (i % 4 === 3) {
          await sleep(16);
        }
      }
    },
    [getHostPeer]
  );

  const streamTrackToAllPeers = useCallback(() => {
    const hostPeer = getHostPeer();
    if (!hostPeer || !hostTrackRef.current) return;
    const peers = hostPeer.getConnectedPeerIds();
    for (const peerId of peers) {
      void streamTrackToPeer(peerId);
    }
  }, [getHostPeer, streamTrackToPeer]);

  // Called by Host when a peer joins or explicitly requests the track
  const ensurePeerHasMusic = useCallback(
    (peerId: string, force = false) => {
      if (!hostTrackRef.current) return;
      if (force) {
        streamedPeersRef.current.delete(peerId);
      }
      // Small delay lets initial SYNC_STATE settle first
      window.setTimeout(() => {
        void streamTrackToPeer(peerId);
      }, 150);
    },
    [streamTrackToPeer]
  );

  // Called by Host when a peer disconnects so reconnects can re-receive track
  const clearPeerMusicRecord = useCallback((peerId?: string) => {
    if (peerId) {
      streamedPeersRef.current.delete(peerId);
    }
  }, []);

  // Client handler for MUSIC_CHUNK
  const handleHostMusicMessage = useCallback(
    (msg: HostToClientMessage) => {
      if (msg.type !== 'MUSIC_CHUNK') return;
      const bytes = toUint8Array(msg.data);
      if (!bytes) return;

      if (!incomingRef.current || incomingRef.current.trackId !== msg.trackId) {
        incomingRef.current = {
          trackId: msg.trackId,
          totalChunks: msg.totalChunks,
          mimeType: msg.mimeType,
          name: msg.name,
          chunks: new Map<number, Uint8Array>(),
        };
      }

      const acc = incomingRef.current;
      acc.chunks.set(msg.index, bytes);
      const pct = Math.min(100, Math.round((acc.chunks.size / Math.max(1, acc.totalChunks)) * 100));
      setDownloadProgress(pct);

      if (acc.chunks.size >= acc.totalChunks) {
        const ordered: BlobPart[] = [];
        for (let i = 0; i < acc.totalChunks; i++) {
          const part = acc.chunks.get(i);
          if (!part) return;
          ordered.push(new Uint8Array(part));
        }
        const blob = new Blob(ordered, { type: acc.mimeType || 'audio/mpeg' });
        incomingRef.current = null;
        attachBlobToAudio(blob, msg.trackId);
      }
    },
    [attachBlobToAudio]
  );

  // React to roomMusic state updates (from SYNC_STATE)
  useEffect(() => {
    if (!roomMusic) {
      if (loadedTrackIdRef.current || incomingRef.current) {
        incomingRef.current = null;
        requestedTrackIdRef.current = null;
        clearLocalAudio();
      }
      return;
    }

    // Track switched away from what we loaded
    if (loadedTrackIdRef.current && loadedTrackIdRef.current !== roomMusic.trackId) {
      clearLocalAudio();
    }

    if (loadedTrackIdRef.current === roomMusic.trackId) {
      void syncAudioPlayback(false);
    } else if (!isHost && requestedTrackIdRef.current !== roomMusic.trackId) {
      // Wait briefly for host auto-stream; if nothing arrives, request track
      const targetId = roomMusic.trackId;
      const timer = window.setTimeout(() => {
        if (
          roomMusicRef.current?.trackId === targetId &&
          loadedTrackIdRef.current !== targetId &&
          incomingRef.current?.trackId !== targetId &&
          requestedTrackIdRef.current !== targetId
        ) {
          requestedTrackIdRef.current = targetId;
          onRequestMusicFromHost(targetId);
        }
      }, 1400);
      return () => window.clearTimeout(timer);
    }
  }, [
    roomMusic,
    roomMusic?.trackId,
    roomMusic?.isPlaying,
    roomMusic?.updatedAt,
    isHost,
    clearLocalAudio,
    syncAudioPlayback,
    onRequestMusicFromHost,
  ]);

  // Host picks audio file from phone
  const selectHostMusic = useCallback(
    async (file: File) => {
      if (!isHost) return;
      setMusicError(null);

      if (!isAudioFile(file)) {
        setMusicError('INVALID_FILE');
        return;
      }
      if (file.size === 0 || file.size > MAX_MUSIC_BYTES) {
        setMusicError('TOO_LARGE');
        return;
      }

      const buf = await file.arrayBuffer();
      const chunks: ArrayBuffer[] = [];
      for (let offset = 0; offset < buf.byteLength; offset += CHUNK_SIZE) {
        chunks.push(buf.slice(offset, offset + CHUNK_SIZE));
      }
      if (chunks.length === 0) {
        setMusicError('INVALID_FILE');
        return;
      }

      const trackId = `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const mimeType = inferAudioMime(file);

      streamGenRef.current += 1;
      streamedPeersRef.current.clear();
      hostTrackRef.current = {
        trackId,
        name: file.name,
        mimeType,
        chunks,
      };

      const nextState: RoomMusicState = {
        trackId,
        name: file.name,
        mimeType,
        size: file.size,
        totalChunks: chunks.length,
        isPlaying: true,
        offsetSec: 0,
        updatedAt: Date.now(),
      };

      // Update ref immediately before attaching blob so syncAudioPlayback sees it
      roomMusicRef.current = nextState;
      const blob = new Blob([buf], { type: mimeType });
      attachBlobToAudio(blob, trackId);
      onHostMusicStateChange(nextState);

      // Stream to all currently connected remote players
      window.setTimeout(() => {
        streamTrackToAllPeers();
      }, 80);
    },
    [isHost, attachBlobToAudio, onHostMusicStateChange, streamTrackToAllPeers]
  );

  const toggleHostMusicPlay = useCallback(() => {
    if (!isHost || !roomMusicRef.current) return;
    const current = roomMusicRef.current;
    const audio = audioRef.current;
    const currentPos =
      audio && Number.isFinite(audio.currentTime)
        ? audio.currentTime
        : computeSyncedPosition(current, audio?.duration ?? 0);

    const nextState: RoomMusicState = {
      ...current,
      isPlaying: !current.isPlaying,
      offsetSec: currentPos,
      updatedAt: Date.now(),
    };
    roomMusicRef.current = nextState;
    onHostMusicStateChange(nextState);
    void syncAudioPlayback(true);
  }, [isHost, computeSyncedPosition, onHostMusicStateChange, syncAudioPlayback]);

  const clearHostMusic = useCallback(() => {
    if (!isHost) return;
    streamGenRef.current += 1;
    hostTrackRef.current = null;
    streamedPeersRef.current.clear();
    setMusicError(null);
    clearLocalAudio();
    roomMusicRef.current = null;
    onHostMusicStateChange(null);
  }, [isHost, clearLocalAudio, onHostMusicStateChange]);

  const unlockAudio = useCallback(() => {
    void syncAudioPlayback(true);
  }, [syncAudioPlayback]);

  const toggleLocalMute = useCallback(() => {
    setLocalMuted((prev) => !prev);
  }, []);

  const setLocalVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setLocalVolumeState(clamped);
    if (clamped > 0) {
      setLocalMuted(false);
    }
  }, []);

  const controls: RoomMusicControls = {
    musicState: roomMusic,
    downloadProgress: isHost && roomMusic ? 100 : downloadProgress,
    isTrackReady: Boolean(roomMusic && loadedTrackId === roomMusic.trackId),
    needsUnlock,
    localMuted,
    localVolume,
    musicError,
    selectHostMusic,
    toggleHostMusicPlay,
    clearHostMusic,
    unlockAudio,
    toggleLocalMute,
    setLocalVolume,
  };

  return {
    controls,
    handleHostMusicMessage,
    ensurePeerHasMusic,
    clearPeerMusicRecord,
    resetAllMusic,
  };
}
