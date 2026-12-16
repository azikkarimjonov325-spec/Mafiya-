export type GameType = 'uno' | 'mafia';
export type Language = 'uz' | 'ru' | 'en';

export interface PlayerProfile {
  playerId: string;
  nickname: string;
  avatarId: string;
  unoWins: number;
  mafiaWins: number;
  gamesPlayed: number;
  lang: Language;
  muted: boolean;
}

export interface RoomPlayer {
  id: string;
  name: string;
  avatarId: string;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  peerId?: string;
  isSpectator?: boolean;
}

export type LobbyPhase = 'HOME' | 'LOBBY' | 'PLAYING';

/* ==================== UNO TYPES ==================== */
export type UnoColor = 'red' | 'blue' | 'green' | 'yellow';
export type UnoWildColor = UnoColor | 'wild';
export type UnoValue =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoWildColor;
  value: UnoValue;
}

export interface UnoPublicPlayer {
  id: string;
  name: string;
  avatarId: string;
  isBot: boolean;
  cardCount: number;
  saidUno: boolean;
  vulnerableToCatch: boolean;
  connected: boolean;
}

export interface UnoLogEntry {
  id: string;
  key: string;
  params?: Record<string, string | number>;
  timestamp: number;
}

export interface UnoClientState {
  phase: 'PLAYING' | 'GAME_OVER';
  players: UnoPublicPlayer[];
  myHand: UnoCard[];
  topCard: UnoCard;
  activeColor: UnoColor;
  currentTurnIndex: number;
  direction: 1 | -1;
  pendingDraw: number;
  pendingDrawType: 'draw2' | 'wild4' | null;
  turnDeadline: number;
  deckCount: number;
  deckDecksUsed: number;
  winnerId: string | null;
  lastEvent: UnoLogEntry | null;
}

/* Host internal state holds all hands */
export interface UnoHostState extends Omit<UnoClientState, 'myHand'> {
  hands: Record<string, UnoCard[]>;
  drawPile: UnoCard[];
  discardPile: UnoCard[];
}

/* ==================== MAFIA TYPES ==================== */
export type MafiaRole =
  | 'citizen'
  | 'mafia'
  | 'don'
  | 'sheriff'
  | 'doctor'
  | 'maniac'
  | 'blocker';

export type MafiaFaction = 'citizens' | 'mafia' | 'maniac';

export type MafiaPhase =
  | 'ROLE_REVEAL'
  | 'NIGHT'
  | 'DAY_DISCUSSION'
  | 'VOTING'
  | 'GAME_OVER';

export interface MafiaPublicPlayer {
  id: string;
  name: string;
  avatarId: string;
  isBot: boolean;
  alive: boolean;
  connected: boolean;
  revealedRole?: MafiaRole; // Only populated when dead (if revealed) or GAME_OVER, or for mafia teammates
  hasActedNight?: boolean;
}

export interface MafiaChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  isSystem?: boolean;
  systemKey?: string;
  systemParams?: Record<string, string | number>;
  timestamp: number;
}

export interface SheriffCheckResult {
  targetId: string;
  targetName: string;
  isGuilty: boolean;
  nightNumber: number;
}

export interface MafiaReportEntry {
  key: string;
  params?: Record<string, string | number>;
}

export type MafiaTimerOption = 30 | 60 | 120;

export interface MafiaClientState {
  phase: MafiaPhase;
  round: number;
  phaseDeadline: number;
  phaseDurationMs: number;
  players: MafiaPublicPlayer[];
  myRole: MafiaRole;
  mafiaTeammates: string[]; // IDs of fellow mafia/don if player is mafia/don
  mafiaVotes: Record<string, string>; // mafiaPlayerId -> targetId (visible only to mafia)
  myNightTarget: string | null;
  lastDoctorHealId: string | null;
  sheriffResults: SheriffCheckResult[];
  myVote: string | null; // playerId or 'SKIP'
  votes: Record<string, string>; // voterId -> targetId | 'SKIP'
  morningReport: MafiaReportEntry[];
  chat: MafiaChatMessage[];
  winnerFaction: MafiaFaction | null;
  roleRevealAckIds: string[];
  skipDayVoterIds: string[];
  spectatorNightActions?: {
    mafiaVotes: Record<string, string>;
    doctorTarget: string | null;
    sheriffTarget: string | null;
    maniacTarget: string | null;
    blockerTarget: string | null;
  };
}

export interface MafiaHostState {
  phase: MafiaPhase;
  round: number;
  phaseDeadline: number;
  phaseDurationMs: number;
  players: Array<{
    id: string;
    name: string;
    avatarId: string;
    isBot: boolean;
    alive: boolean;
    connected: boolean;
    role: MafiaRole;
  }>;
  nightActions: {
    mafiaVotes: Record<string, string>;
    doctorTarget: string | null;
    sheriffTarget: string | null;
    maniacTarget: string | null;
    blockerTarget: string | null;
    donCheckTarget: string | null;
  };
  lastDoctorHealId: string | null;
  sheriffHistory: SheriffCheckResult[];
  votes: Record<string, string>;
  morningReport: MafiaReportEntry[];
  chat: MafiaChatMessage[];
  winnerFaction: MafiaFaction | null;
  roleRevealAckIds: string[];
  skipDayVoterIds: string[];
}

/* ==================== ROOM MUSIC TYPES ==================== */
export interface RoomMusicState {
  trackId: string;
  name: string;
  mimeType: string;
  size: number;
  totalChunks: number;
  isPlaying: boolean;
  offsetSec: number;
  updatedAt: number;
}

/* ==================== NETWORK MESSAGES ==================== */
export interface RoomSnapshot {
  roomCode: string;
  gameType: GameType;
  hostId: string;
  players: RoomPlayer[];
  lobbyPhase: LobbyPhase;
  mafiaTimerSec: MafiaTimerOption;
  music: RoomMusicState | null;
}

export type ClientToHostMessage =
  | { type: 'JOIN'; player: { id: string; name: string; avatarId: string } }
  | { type: 'PING' }
  | { type: 'REQUEST_MUSIC'; playerId: string; trackId: string }
  | { type: 'SPECTATE_GAME'; playerId: string }
  | { type: 'PLAY_CARD'; playerId: string; cardId: string; chosenColor?: UnoColor }
  | { type: 'DRAW_CARD'; playerId: string }
  | { type: 'CALL_UNO'; playerId: string }
  | { type: 'CATCH_UNO'; catcherId: string; targetId: string }
  | { type: 'MAFIA_ACK_ROLE'; playerId: string }
  | { type: 'NIGHT_ACTION'; playerId: string; targetId: string }
  | { type: 'CHAT_MSG'; playerId: string; text: string }
  | { type: 'MAFIA_QUICK_ACCUSATION'; playerId: string; kind: 'suspect' | 'innocent' | 'vote'; targetId?: string }
  | { type: 'MAFIA_SKIP_DAY'; playerId: string }
  | { type: 'CAST_VOTE'; playerId: string; targetId: string };

export type HostToClientMessage =
  | { type: 'PONG' }
  | { type: 'ERROR'; code: 'ROOM_FULL' | 'GAME_IN_PROGRESS' | 'INVALID' }
  | {
      type: 'MUSIC_CHUNK';
      trackId: string;
      index: number;
      totalChunks: number;
      mimeType: string;
      name: string;
      data: ArrayBuffer;
    }
  | {
      type: 'SYNC_STATE';
      room: RoomSnapshot;
      uno: UnoClientState | null;
      mafia: MafiaClientState | null;
      serverNow: number;
    };
