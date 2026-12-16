import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ClientToHostMessage,
  GameType,
  Language,
  MafiaClientState,
  MafiaHostState,
  MafiaTimerOption,
  PlayerProfile,
  RoomMusicState,
  RoomPlayer,
  RoomSnapshot,
  UnoClientState,
  UnoColor,
  UnoHostState,
} from '../types/game';
import { ClientPeerNode, generateRoomCode, HostPeerNode } from '../network/peerManager';
import { useRoomMusic } from './useRoomMusic';
import {
  catchUno,
  createUnoGame,
  drawUnoTurn,
  leaveUnoToSpectate,
  pickSmartBotMove,
  playUnoCard,
  shoutUno,
  toUnoClientState,
} from '../games/unoEngine';
import {
  acknowledgeRoleReveal,
  addMafiaChat,
  areAllNightActionsSubmitted,
  areAllVotesCast,
  createMafiaGame,
  resolveNightPhase,
  resolveVotingPhase,
  runMafiaBotDayChatter,
  runMafiaBotNightActions,
  runMafiaBotVotes,
  startNightPhase,
  startVotingPhase,
  stepOutMafiaToSpectate,
  submitMafiaVote,
  submitNightAction,
  toMafiaClientState,
  voteSkipDay,
} from '../games/mafiaEngine';
import { AVATAR_OPTIONS } from '../components/Avatars';
import { t } from '../i18n/translations';

const BOT_NAMES = [
  'AzizBot', 'MadinaAI', 'TimurBot', 'LolaAI', 'RustamBot',
  'ZarinaAI', 'SardorBot', 'MalikaAI', 'BoburBot', 'DilnozaAI',
  'JasurBot', 'KamolaAI', 'FarruxBot', 'NargizaAI', 'UlugbekBot',
  'ShahnozaAI', 'AnvarBot', 'GulnoraAI', 'OtabekBot',
];

export function useRoomSession(
  profile: PlayerProfile,
  onGameComplete: (game: GameType, won: boolean) => void
) {
  const [isHost, setIsHost] = useState(false);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [unoState, setUnoState] = useState<UnoClientState | null>(null);
  const [mafiaState, setMafiaState] = useState<MafiaClientState | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [clockOffset, setClockOffset] = useState(0);

  // Authoritative refs (Host only)
  const hostPeerRef = useRef<HostPeerNode | null>(null);
  const clientPeerRef = useRef<ClientPeerNode | null>(null);
  const roomRef = useRef<RoomSnapshot | null>(null);
  const unoHostRef = useRef<UnoHostState | null>(null);
  const mafiaHostRef = useRef<MafiaHostState | null>(null);
  const langRef = useRef<Language>(profile.lang);
  const rewardedGameIdRef = useRef<string | null>(null);
  const hostIdCollisionRetriesRef = useRef<number>(0);

  // Bot & sync pacing timestamps
  const nextBotActionAtRef = useRef<number>(0);
  const nextBotChatterAtRef = useRef<number>(0);
  const nightResolveAtRef = useRef<number>(0);
  const lastPeriodicSyncAtRef = useRef<number>(0);

  // Music handler refs to bridge peer callbacks cleanly
  const ensurePeerHasMusicRef = useRef<(peerId: string, force?: boolean) => void>(() => {});
  const handleHostMusicMsgRef = useRef<(msg: Parameters<ReturnType<typeof useRoomMusic>['handleHostMusicMessage']>[0]) => void>(() => {});
  const resetMusicRef = useRef<() => void>(() => {});

  useEffect(() => {
    langRef.current = profile.lang;
  }, [profile.lang]);

  // Stats tracker when game transitions to GAME_OVER
  useEffect(() => {
    if (unoState?.phase === 'GAME_OVER' && room) {
      if (!unoState.players.some((p) => p.id === profile.playerId)) return;
      const gameKey = `uno_${room.roomCode}_${unoState.winnerId}_${unoState.players.length}`;
      if (rewardedGameIdRef.current !== gameKey) {
        rewardedGameIdRef.current = gameKey;
        const won = unoState.winnerId === profile.playerId;
        onGameComplete('uno', won);
      }
    }
  }, [unoState?.phase, unoState?.winnerId, unoState?.players, room, profile.playerId, onGameComplete]);

  useEffect(() => {
    if (mafiaState?.phase === 'GAME_OVER' && room) {
      if (!mafiaState.players.some((p) => p.id === profile.playerId)) return;
      const gameKey = `mafia_${room.roomCode}_${mafiaState.round}_${mafiaState.winnerFaction}`;
      if (rewardedGameIdRef.current !== gameKey) {
        rewardedGameIdRef.current = gameKey;
        const isMafiaRole = mafiaState.myRole === 'mafia' || mafiaState.myRole === 'don';
        const won =
          (mafiaState.winnerFaction === 'mafia' && isMafiaRole) ||
          (mafiaState.winnerFaction === 'maniac' && mafiaState.myRole === 'maniac') ||
          (mafiaState.winnerFaction === 'citizens' && !isMafiaRole && mafiaState.myRole !== 'maniac');
        onGameComplete('mafia', won);
      }
    }
  }, [mafiaState?.phase, mafiaState?.winnerFaction, mafiaState?.myRole, mafiaState?.round, mafiaState?.players, room, profile.playerId, onGameComplete]);

  const broadcastFromHost = useCallback(() => {
    const r = roomRef.current;
    if (!r) return;
    const now = Date.now();
    lastPeriodicSyncAtRef.current = now;

    // Update host local React view
    setRoom({ ...r, players: [...r.players] });
    setUnoState(unoHostRef.current ? toUnoClientState(unoHostRef.current, profile.playerId) : null);
    setMafiaState(mafiaHostRef.current ? toMafiaClientState(mafiaHostRef.current, profile.playerId) : null);
    setClockOffset(0);

    // Send personalized sanitized SYNC_STATE to each remote human player
    const hostPeer = hostPeerRef.current;
    if (!hostPeer) return;

    for (const p of r.players) {
      if (p.isBot || p.isHost || !p.connected) continue;
      hostPeer.sendToPlayer(p.id, {
        type: 'SYNC_STATE',
        room: r,
        uno: unoHostRef.current ? toUnoClientState(unoHostRef.current, p.id) : null,
        mafia: mafiaHostRef.current ? toMafiaClientState(mafiaHostRef.current, p.id) : null,
        serverNow: now,
      });
    }
  }, [profile.playerId]);

  const handleHostAction = useCallback(
    (msg: ClientToHostMessage, peerId?: string) => {
      const r = roomRef.current;
      if (!r) return;
      const now = Date.now();

      if (msg.type === 'JOIN') {
        const existing = r.players.find((p) => p.id === msg.player.id);
        if (existing) {
          existing.name = msg.player.name;
          existing.avatarId = msg.player.avatarId;
          existing.connected = true;
          existing.peerId = peerId;
          if (unoHostRef.current) {
            const up = unoHostRef.current.players.find((p) => p.id === msg.player.id);
            if (up) up.connected = true;
          }
          if (mafiaHostRef.current) {
            const mp = mafiaHostRef.current.players.find((p) => p.id === msg.player.id);
            if (mp) mp.connected = true;
          }
          broadcastFromHost();
          if (peerId && r.music) {
            ensurePeerHasMusicRef.current(peerId);
          }
          return;
        }

        const remoteHumanCount = r.players.filter((p) => !p.isHost && !p.isBot).length;
        if (r.players.length >= 20 || remoteHumanCount >= 19) {
          if (peerId) hostPeerRef.current?.sendToPeer(peerId, { type: 'ERROR', code: 'ROOM_FULL' });
          return;
        }

        // Players joining while a match is underway sit and watch as spectators until the game ends
        r.players.push({
          id: msg.player.id,
          name: msg.player.name,
          avatarId: msg.player.avatarId,
          isBot: false,
          isHost: false,
          connected: true,
          peerId,
          isSpectator: r.lobbyPhase !== 'LOBBY',
        });
        broadcastFromHost();
        if (peerId && r.music) {
          ensurePeerHasMusicRef.current(peerId);
        }
        return;
      }

      if (msg.type === 'REQUEST_MUSIC') {
        if (peerId && r.music && r.music.trackId === msg.trackId) {
          ensurePeerHasMusicRef.current(peerId, true);
        }
        return;
      }

      // UNO Actions
      if (r.gameType === 'uno' && unoHostRef.current) {
        const u = unoHostRef.current;
        let mutated = false;
        if (msg.type === 'SPECTATE_GAME') {
          mutated = leaveUnoToSpectate(u, msg.playerId, now);
          if (mutated) {
            const rp = r.players.find((p) => p.id === msg.playerId);
            if (rp) rp.isSpectator = true;
            nextBotActionAtRef.current = now + 950;
          }
        } else if (msg.type === 'PLAY_CARD') {
          mutated = playUnoCard(u, msg.playerId, msg.cardId, msg.chosenColor, now);
          if (mutated) nextBotActionAtRef.current = now + 950;
        } else if (msg.type === 'DRAW_CARD') {
          mutated = drawUnoTurn(u, msg.playerId, false, now);
          if (mutated) nextBotActionAtRef.current = now + 950;
        } else if (msg.type === 'CALL_UNO') {
          mutated = shoutUno(u, msg.playerId, now);
        } else if (msg.type === 'CATCH_UNO') {
          mutated = catchUno(u, msg.catcherId, msg.targetId, now);
        }
        if (mutated) broadcastFromHost();
        return;
      }

      // MAFIA Actions
      if (r.gameType === 'mafia' && mafiaHostRef.current) {
        const m = mafiaHostRef.current;
        let mutated = false;
        if (msg.type === 'SPECTATE_GAME') {
          mutated = stepOutMafiaToSpectate(m, msg.playerId, langRef.current, now);
          if (mutated) {
            const rp = r.players.find((p) => p.id === msg.playerId);
            if (rp) rp.isSpectator = true;
            if (m.phase === 'NIGHT' && areAllNightActionsSubmitted(m)) {
              nightResolveAtRef.current = now + 900;
            } else if (m.phase === 'VOTING' && areAllVotesCast(m)) {
              resolveVotingPhase(m, langRef.current, now);
              nextBotActionAtRef.current = now + 1400;
            }
          }
        } else if (msg.type === 'MAFIA_ACK_ROLE') {
          mutated = acknowledgeRoleReveal(m, msg.playerId, now);
          if (mutated && m.phase === 'NIGHT') nextBotActionAtRef.current = now + 1300;
        } else if (msg.type === 'NIGHT_ACTION') {
          mutated = submitNightAction(m, msg.playerId, msg.targetId);
          if (mutated && areAllNightActionsSubmitted(m)) {
            nightResolveAtRef.current = now + 900;
          }
        } else if (msg.type === 'CHAT_MSG') {
          mutated = addMafiaChat(m, msg.playerId, msg.text, now);
        } else if (msg.type === 'MAFIA_QUICK_ACCUSATION') {
          const targetName = m.players.find((p) => p.id === msg.targetId)?.name || '';
          const text =
            msg.kind === 'suspect'
              ? t(langRef.current, 'quickAccuse', { name: targetName })
              : msg.kind === 'vote'
              ? t(langRef.current, 'quickVoteCall', { name: targetName })
              : t(langRef.current, 'quickInnocent');
          mutated = addMafiaChat(m, msg.playerId, text, now);
        } else if (msg.type === 'MAFIA_SKIP_DAY') {
          mutated = voteSkipDay(m, msg.playerId, now);
          if (mutated && m.phase === 'VOTING') nextBotActionAtRef.current = now + 1300;
        } else if (msg.type === 'CAST_VOTE') {
          mutated = submitMafiaVote(m, msg.playerId, msg.targetId);
          if (mutated && areAllVotesCast(m)) {
            resolveVotingPhase(m, langRef.current, now);
            nextBotActionAtRef.current = now + 1400;
          }
        }
        if (mutated) broadcastFromHost();
      }
    },
    [broadcastFromHost]
  );

  // Host Authoritative Game Loop (Timers + AI Bots + Periodic Timer Tick SYNC_STATE)
  useEffect(() => {
    if (!isHost) return;

    const timer = window.setInterval(() => {
      const r = roomRef.current;
      if (!r || r.lobbyPhase !== 'PLAYING') return;
      const now = Date.now();
      let mutated = false;

      // UNO Loop
      if (r.gameType === 'uno' && unoHostRef.current && unoHostRef.current.phase === 'PLAYING') {
        const u = unoHostRef.current;

        // 15s timeout enforcement
        if (now >= u.turnDeadline) {
          const active = u.players[u.currentTurnIndex];
          if (active) {
            mutated = drawUnoTurn(u, active.id, true, now);
            nextBotActionAtRef.current = now + 900;
          }
        } else {
          // Bot checks if anyone is vulnerable to Catch
          const vulnerable = u.players.find((p) => p.vulnerableToCatch && !p.isBot);
          if (vulnerable && Math.random() < 0.08) {
            const randomBot = u.players.find((p) => p.isBot && p.id !== vulnerable.id);
            if (randomBot && catchUno(u, randomBot.id, vulnerable.id, now)) {
              mutated = true;
            }
          }

          // Active Bot Turn
          const active = u.players[u.currentTurnIndex];
          if (active && active.isBot && now >= nextBotActionAtRef.current) {
            const hand = u.hands[active.id] || [];
            if (hand.length === 2 && !active.saidUno && Math.random() < 0.8) {
              shoutUno(u, active.id, now);
            }
            const move = pickSmartBotMove(u, active.id);
            if (move.action === 'play') {
              mutated = playUnoCard(u, active.id, move.cardId, move.color, now);
            } else {
              mutated = drawUnoTurn(u, active.id, false, now);
            }
            nextBotActionAtRef.current = now + 950;
          }
        }
      }

      // MAFIA Loop
      if (r.gameType === 'mafia' && mafiaHostRef.current && mafiaHostRef.current.phase !== 'GAME_OVER') {
        const m = mafiaHostRef.current;

        if (m.phase === 'ROLE_REVEAL') {
          if (now >= m.phaseDeadline) {
            startNightPhase(m, now);
            nextBotActionAtRef.current = now + 1300;
            mutated = true;
          }
        } else if (m.phase === 'NIGHT') {
          if (now >= nextBotActionAtRef.current) {
            if (runMafiaBotNightActions(m)) {
              mutated = true;
            }
            nextBotActionAtRef.current = now + 1400;
          }

          if (now >= m.phaseDeadline) {
            resolveNightPhase(m, langRef.current, now);
            nightResolveAtRef.current = 0;
            nextBotChatterAtRef.current = now + 2200;
            mutated = true;
          } else if (areAllNightActionsSubmitted(m)) {
            if (nightResolveAtRef.current === 0) {
              nightResolveAtRef.current = now + 900;
            } else if (now >= nightResolveAtRef.current) {
              resolveNightPhase(m, langRef.current, now);
              nightResolveAtRef.current = 0;
              nextBotChatterAtRef.current = now + 2200;
              mutated = true;
            }
          }
        } else if (m.phase === 'DAY_DISCUSSION') {
          if (now >= nextBotChatterAtRef.current) {
            if (runMafiaBotDayChatter(m, langRef.current, now)) {
              mutated = true;
            }
            nextBotChatterAtRef.current = now + 4800 + Math.random() * 2500;
          }
          if (now >= m.phaseDeadline) {
            startVotingPhase(m, now);
            nextBotActionAtRef.current = now + 1400;
            mutated = true;
          }
        } else if (m.phase === 'VOTING') {
          if (now >= nextBotActionAtRef.current) {
            if (runMafiaBotVotes(m)) {
              mutated = true;
            }
            nextBotActionAtRef.current = now + 1200;
          }
          if (now >= m.phaseDeadline || areAllVotesCast(m)) {
            resolveVotingPhase(m, langRef.current, now);
            nextBotActionAtRef.current = now + 1500;
            mutated = true;
          }
        }
      }

      // Broadcast SYNC_STATE on any mutation OR every 1s timer tick while active
      if (mutated || now - lastPeriodicSyncAtRef.current >= 1000) {
        broadcastFromHost();
      }
    }, 350);

    return () => window.clearInterval(timer);
  }, [isHost, broadcastFromHost]);

  const leaveRoom = useCallback(() => {
    resetMusicRef.current();
    hostPeerRef.current?.destroy();
    hostPeerRef.current = null;
    clientPeerRef.current?.destroy();
    clientPeerRef.current = null;
    roomRef.current = null;
    unoHostRef.current = null;
    mafiaHostRef.current = null;
    rewardedGameIdRef.current = null;
    hostIdCollisionRetriesRef.current = 0;
    setIsHost(false);
    setRoom(null);
    setUnoState(null);
    setMafiaState(null);
    setConnectionStatus('idle');
    setErrorCode(null);
  }, []);

  const startHostNode = useCallback(
    (code: string) => {
      hostPeerRef.current?.destroy();
      const node = new HostPeerNode(code, {
        onReady: () => {
          setConnectionStatus('connected');
          setErrorCode(null);
        },
        onClientMessage: (peerId, msg) => {
          handleHostAction(msg, peerId);
        },
        onClientDisconnect: (playerId) => {
          const r = roomRef.current;
          if (!r) return;
          if (r.lobbyPhase === 'LOBBY') {
            r.players = r.players.filter((p) => p.id !== playerId);
          } else {
            const p = r.players.find((pl) => pl.id === playerId);
            if (p) p.connected = false;
            if (unoHostRef.current) {
              const up = unoHostRef.current.players.find((pl) => pl.id === playerId);
              if (up) up.connected = false;
            }
            if (mafiaHostRef.current) {
              const mp = mafiaHostRef.current.players.find((pl) => pl.id === playerId);
              if (mp) mp.connected = false;
            }
          }
          broadcastFromHost();
        },
        onError: (errType) => {
          // Retry once with a fresh code if the 5-char code happened to collide
          if (errType === 'unavailable-id' && hostIdCollisionRetriesRef.current < 3) {
            hostIdCollisionRetriesRef.current += 1;
            const freshCode = generateRoomCode();
            if (roomRef.current) {
              roomRef.current.roomCode = freshCode;
              setRoom({ ...roomRef.current, players: [...roomRef.current.players] });
            }
            startHostNode(freshCode);
            return;
          }
          setConnectionStatus('error');
          setErrorCode(errType || 'HOST_ERROR');
        },
      });
      hostPeerRef.current = node;
      node.start();
    },
    [handleHostAction, broadcastFromHost]
  );

  const createRoom = useCallback(
    (gameType: GameType) => {
      leaveRoom();
      const code = generateRoomCode();
      const hostPlayer: RoomPlayer = {
        id: profile.playerId,
        name: profile.nickname || 'Host',
        avatarId: profile.avatarId,
        isBot: false,
        isHost: true,
        connected: true,
      };
      const initialRoom: RoomSnapshot = {
        roomCode: code,
        gameType,
        hostId: profile.playerId,
        players: [hostPlayer],
        lobbyPhase: 'LOBBY',
        mafiaTimerSec: 60,
        music: null,
      };

      roomRef.current = initialRoom;
      setIsHost(true);
      setRoom(initialRoom);
      setConnectionStatus('connecting');
      setErrorCode(null);
      startHostNode(code);
    },
    [leaveRoom, profile, startHostNode]
  );

  const joinRoom = useCallback(
    (codeInput: string) => {
      const code = codeInput.trim().toUpperCase();
      if (code.length !== 5) {
        setErrorCode('INVALID_CODE');
        return;
      }
      leaveRoom();
      setIsHost(false);
      setConnectionStatus('connecting');
      setErrorCode(null);

      const node = new ClientPeerNode(
        code,
        {
          id: profile.playerId,
          name: profile.nickname || 'Player',
          avatarId: profile.avatarId,
        },
        {
          onConnected: () => {
            // Wait for initial SYNC_STATE from host to render the lobby
            setConnectionStatus('connected');
          },
          onHostMessage: (msg) => {
            if (msg.type === 'ERROR') {
              setErrorCode(msg.code);
              setConnectionStatus('error');
              return;
            }
            if (msg.type === 'MUSIC_CHUNK') {
              handleHostMusicMsgRef.current(msg);
              return;
            }
            if (msg.type === 'SYNC_STATE') {
              setRoom(msg.room);
              setUnoState(msg.uno);
              setMafiaState(msg.mafia);
              setClockOffset(msg.serverNow - Date.now());
              setConnectionStatus('connected');
            }
          },
          onDisconnected: () => {
            setConnectionStatus('error');
            setErrorCode('DISCONNECTED');
          },
          onError: (err) => {
            setConnectionStatus('error');
            setErrorCode(err);
          },
        }
      );

      clientPeerRef.current = node;
      node.connect();
    },
    [leaveRoom, profile]
  );

  // Lobby Host Actions
  const addBot = useCallback(
    (count = 1) => {
      if (!isHost || !roomRef.current || roomRef.current.lobbyPhase !== 'LOBBY') return;
      const r = roomRef.current;
      for (let i = 0; i < count; i++) {
        if (r.players.length >= 20) break;
        const usedNames = new Set(r.players.map((p) => p.name));
        const availableName = BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot_${r.players.length + 1}`;
        const avatarId = AVATAR_OPTIONS[(r.players.length + 2) % AVATAR_OPTIONS.length].id;
        r.players.push({
          id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: availableName,
          avatarId,
          isBot: true,
          isHost: false,
          connected: true,
        });
      }
      broadcastFromHost();
    },
    [isHost, broadcastFromHost]
  );

  const removeBot = useCallback(
    (botId: string) => {
      if (!isHost || !roomRef.current || roomRef.current.lobbyPhase !== 'LOBBY') return;
      roomRef.current.players = roomRef.current.players.filter((p) => p.id !== botId);
      broadcastFromHost();
    },
    [isHost, broadcastFromHost]
  );

  const switchGameType = useCallback(
    (gameType: GameType) => {
      if (!isHost || !roomRef.current || roomRef.current.lobbyPhase !== 'LOBBY') return;
      roomRef.current.gameType = gameType;
      broadcastFromHost();
    },
    [isHost, broadcastFromHost]
  );

  const setMafiaTimer = useCallback(
    (seconds: MafiaTimerOption) => {
      if (!isHost || !roomRef.current || roomRef.current.lobbyPhase !== 'LOBBY') return;
      roomRef.current.mafiaTimerSec = seconds;
      broadcastFromHost();
    },
    [isHost, broadcastFromHost]
  );

  const startGame = useCallback(() => {
    if (!isHost || !roomRef.current) return;
    const r = roomRef.current;
    if (r.players.length < 4) return;
    const now = Date.now();
    r.lobbyPhase = 'PLAYING';
    r.players.forEach((p) => {
      p.isSpectator = false;
    });
    rewardedGameIdRef.current = null;

    if (r.gameType === 'uno') {
      mafiaHostRef.current = null;
      unoHostRef.current = createUnoGame(r.players, now);
      nextBotActionAtRef.current = now + 1100;
    } else {
      unoHostRef.current = null;
      mafiaHostRef.current = createMafiaGame(r.players, r.mafiaTimerSec, now);
      nightResolveAtRef.current = 0;
    }
    broadcastFromHost();
  }, [isHost, broadcastFromHost]);

  const returnToLobby = useCallback(() => {
    if (!isHost || !roomRef.current) return;
    roomRef.current.lobbyPhase = 'LOBBY';
    roomRef.current.players.forEach((p) => {
      p.isSpectator = false;
    });
    unoHostRef.current = null;
    mafiaHostRef.current = null;
    rewardedGameIdRef.current = null;
    broadcastFromHost();
  }, [isHost, broadcastFromHost]);

  // Unified Dispatcher for Gameplay Actions
  const dispatchAction = useCallback(
    (msg: ClientToHostMessage) => {
      if (isHost) {
        handleHostAction(msg);
      } else {
        clientPeerRef.current?.send(msg);
      }
    },
    [isHost, handleHostAction]
  );

  const playCard = useCallback(
    (cardId: string, chosenColor?: UnoColor) => {
      dispatchAction({ type: 'PLAY_CARD', playerId: profile.playerId, cardId, chosenColor });
    },
    [dispatchAction, profile.playerId]
  );

  const drawCard = useCallback(() => {
    dispatchAction({ type: 'DRAW_CARD', playerId: profile.playerId });
  }, [dispatchAction, profile.playerId]);

  const pressUno = useCallback(() => {
    dispatchAction({ type: 'CALL_UNO', playerId: profile.playerId });
  }, [dispatchAction, profile.playerId]);

  const pressCatch = useCallback(
    (targetId: string) => {
      dispatchAction({ type: 'CATCH_UNO', catcherId: profile.playerId, targetId });
    },
    [dispatchAction, profile.playerId]
  );

  const ackMafiaRole = useCallback(() => {
    dispatchAction({ type: 'MAFIA_ACK_ROLE', playerId: profile.playerId });
  }, [dispatchAction, profile.playerId]);

  const submitNightTarget = useCallback(
    (targetId: string) => {
      dispatchAction({ type: 'NIGHT_ACTION', playerId: profile.playerId, targetId });
    },
    [dispatchAction, profile.playerId]
  );

  const sendMafiaChat = useCallback(
    (text: string) => {
      dispatchAction({ type: 'CHAT_MSG', playerId: profile.playerId, text });
    },
    [dispatchAction, profile.playerId]
  );

  const sendQuickAccusation = useCallback(
    (kind: 'suspect' | 'innocent' | 'vote', targetId?: string) => {
      dispatchAction({ type: 'MAFIA_QUICK_ACCUSATION', playerId: profile.playerId, kind, targetId });
    },
    [dispatchAction, profile.playerId]
  );

  const skipMafiaDay = useCallback(() => {
    dispatchAction({ type: 'MAFIA_SKIP_DAY', playerId: profile.playerId });
  }, [dispatchAction, profile.playerId]);

  const castMafiaVote = useCallback(
    (targetId: string) => {
      dispatchAction({ type: 'CAST_VOTE', playerId: profile.playerId, targetId });
    },
    [dispatchAction, profile.playerId]
  );

  const spectateGame = useCallback(() => {
    dispatchAction({ type: 'SPECTATE_GAME', playerId: profile.playerId });
  }, [dispatchAction, profile.playerId]);

  const handleHostMusicStateChange = useCallback(
    (nextMusic: RoomMusicState | null) => {
      if (!roomRef.current) return;
      roomRef.current.music = nextMusic;
      broadcastFromHost();
    },
    [broadcastFromHost]
  );

  const handleRequestMusicFromHost = useCallback(
    (trackId: string) => {
      clientPeerRef.current?.send({
        type: 'REQUEST_MUSIC',
        playerId: profile.playerId,
        trackId,
      });
    },
    [profile.playerId]
  );

  const getHostPeer = useCallback(() => hostPeerRef.current, []);

  const roomMusic = useRoomMusic({
    inRoom: Boolean(room),
    isHost,
    roomMusic: room?.music ?? null,
    clockOffset,
    getHostPeer,
    onHostMusicStateChange: handleHostMusicStateChange,
    onRequestMusicFromHost: handleRequestMusicFromHost,
  });

  useEffect(() => {
    ensurePeerHasMusicRef.current = roomMusic.ensurePeerHasMusic;
    handleHostMusicMsgRef.current = roomMusic.handleHostMusicMessage;
    resetMusicRef.current = roomMusic.resetAllMusic;
  }, [roomMusic.ensurePeerHasMusic, roomMusic.handleHostMusicMessage, roomMusic.resetAllMusic]);

  return {
    isHost,
    room,
    unoState,
    mafiaState,
    connectionStatus,
    errorCode,
    clockOffset,
    musicControls: roomMusic.controls,
    createRoom,
    joinRoom,
    leaveRoom,
    addBot,
    removeBot,
    switchGameType,
    setMafiaTimer,
    startGame,
    returnToLobby,
    playCard,
    drawCard,
    pressUno,
    pressCatch,
    ackMafiaRole,
    submitNightTarget,
    sendMafiaChat,
    sendQuickAccusation,
    skipMafiaDay,
    castMafiaVote,
    spectateGame,
  };
}
