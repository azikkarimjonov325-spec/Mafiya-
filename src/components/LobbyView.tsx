import React, { useState } from 'react';
import { AlertCircle, Bot, Check, Clock, Copy, Crown, Loader2, Play, Plus, Shield, Sparkles, Trash2, Users, Wifi } from 'lucide-react';
import { GameType, Language, MafiaTimerOption, RoomSnapshot } from '../types/game';
import { t } from '../i18n/translations';
import { PlayerAvatar } from './Avatars';
import { soundFX } from '../utils/sound';
import { RoomMusicControls } from '../hooks/useRoomMusic';
import { RoomMusicBar } from './RoomMusicBar';

interface LobbyViewProps {
  lang: Language;
  myPlayerId: string;
  room: RoomSnapshot | null;
  isHost: boolean;
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'error';
  errorCode: string | null;
  musicControls: RoomMusicControls;
  onCreateRoom: (gameType: GameType) => void;
  onJoinRoom: (code: string) => void;
  onAddBot: (count: number) => void;
  onRemoveBot: (botId: string) => void;
  onSwitchGameType: (gameType: GameType) => void;
  onSetMafiaTimer: (seconds: MafiaTimerOption) => void;
  onStartGame: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  lang,
  myPlayerId,
  room,
  isHost,
  connectionStatus,
  errorCode,
  musicControls,
  onCreateRoom,
  onJoinRoom,
  onAddBot,
  onRemoveBot,
  onSwitchGameType,
  onSetMafiaTimer,
  onStartGame,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    soundFX.playClick();
    setTimeout(() => setCopied(false), 1800);
  };

  // HOME SCREEN (No active room)
  if (!room) {
    return (
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6 sm:py-10 flex flex-col justify-center">
        <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-9">
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-50 text-balance">
            {t(lang, 'appTitle')}
          </h1>
          <p className="text-sm sm:text-base text-slate-400 mt-2">
            {t(lang, 'tagline')}
          </p>
        </div>

        {/* Two Game Table Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-6">
          {/* UNO Card */}
          <div className="group relative rounded-2xl bg-[#101A18] border border-emerald-500/25 p-5 sm:p-6 flex flex-col justify-between overflow-hidden">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <div className="text-xs font-medium text-emerald-400 mb-1">
                  4–20 · 15s · +2/+4
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {t(lang, 'unoName')}
                </h2>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  {t(lang, 'unoSubtitle')}
                </p>
              </div>
              {/* Stylized Vector Card Stack */}
              <div className="relative w-16 h-20 shrink-0 select-none">
                <div className="absolute inset-0 rounded-xl bg-amber-500 border-2 border-white/80 rotate-[-10deg] translate-x-[-4px] shadow-md" />
                <div className="absolute inset-0 rounded-xl bg-rose-600 border-2 border-white/90 rotate-[6deg] flex items-center justify-center shadow-lg">
                  <span className="font-display font-extrabold text-white text-base -rotate-12">UNO</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                soundFX.playClick();
                onCreateRoom('uno');
              }}
              className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Sparkles size={17} />
              {t(lang, 'createRoom')} · {t(lang, 'unoName')}
            </button>
          </div>

          {/* MAFIA Card */}
          <div className="group relative rounded-2xl bg-[#181116] border border-rose-500/25 p-5 sm:p-6 flex flex-col justify-between overflow-hidden">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <div className="text-xs font-medium text-rose-400 mb-1">
                  4–20 · 30s / 1m / 2m
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {t(lang, 'mafiaName')}
                </h2>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  {t(lang, 'mafiaSubtitle')}
                </p>
              </div>
              {/* Stylized Vector Mafia Crest */}
              <div className="relative w-16 h-20 shrink-0 select-none">
                <div className="absolute inset-0 rounded-xl bg-slate-900 border border-rose-500/50 rotate-[-6deg] flex items-center justify-center shadow-lg">
                  <Shield size={28} className="text-rose-400" />
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                soundFX.playClick();
                onCreateRoom('mafia');
              }}
              className="w-full h-12 rounded-xl bg-rose-500 hover:bg-rose-400 active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Crown size={17} />
              {t(lang, 'createRoom')} · {t(lang, 'mafiaName')}
            </button>
          </div>
        </div>

        {/* Join Existing Room Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (joinCode.trim().length === 5) {
              soundFX.playClick();
              onJoinRoom(joinCode);
            }
          }}
          className="w-full max-w-lg mx-auto bg-[#111720] border border-white/[0.08] rounded-2xl p-4"
        >
          <label className="block text-xs font-semibold text-slate-300 mb-2">
            {t(lang, 'joinRoom')}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={joinCode}
              maxLength={5}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder={t(lang, 'roomCodePlaceholder')}
              className="min-w-0 flex-1 h-12 px-3 sm:px-4 rounded-xl bg-black/40 border border-white/10 font-mono-num text-sm sm:text-base tracking-[0.16em] sm:tracking-[0.2em] uppercase text-amber-300 placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-sans placeholder:text-xs focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={joinCode.trim().length !== 5 || connectionStatus === 'connecting'}
              className="h-12 px-4 sm:px-6 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:pointer-events-none text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {connectionStatus === 'connecting' ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>{t(lang, 'connecting')}</span>
                </>
              ) : (
                t(lang, 'join')
              )}
            </button>
          </div>

          {errorCode ? (
            <p className="text-xs text-rose-400 mt-2 flex items-center gap-1.5">
              <AlertCircle size={14} className="shrink-0" />
              <span>
                {errorCode === 'ROOM_FULL'
                  ? t(lang, 'roomFullError')
                  : errorCode === 'GAME_IN_PROGRESS'
                  ? t(lang, 'gameInProgressError')
                  : errorCode === 'TIMEOUT'
                  ? t(lang, 'connectionTimedOut')
                  : errorCode === 'DISCONNECTED'
                  ? t(lang, 'disconnectedFromHost')
                  : t(lang, 'connectionError')}
              </span>
            </p>
          ) : null}
        </form>
      </main>
    );
  }

  // ROOM LOBBY SCREEN
  const playerCount = room.players.length;
  const canStart = isHost && playerCount >= 4;
  const botsNeededForFour = Math.max(0, 4 - playerCount);

  return (
    <main className="flex-1 w-full max-w-5xl mx-auto safe-px sm:px-4 py-4 sm:py-5 safe-pb flex flex-col gap-4 sm:gap-5">
      {/* Room Header Card */}
      <div className="bg-[#111720] border border-white/[0.08] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-1">
            <span>{t(lang, 'lobby')} · {t(lang, 'roomCode')}</span>
            <span aria-hidden="true">·</span>
            {connectionStatus === 'connecting' ? (
              <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                <Loader2 size={12} className="animate-spin" />
                {t(lang, 'connecting')}
              </span>
            ) : connectionStatus === 'connected' ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                <Wifi size={12} />
                {t(lang, 'roomReady')}
              </span>
            ) : connectionStatus === 'error' ? (
              <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                <AlertCircle size={12} />
                {errorCode === 'DISCONNECTED' ? t(lang, 'disconnectedFromHost') : t(lang, 'hostError')}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-2xl sm:text-3xl font-bold tracking-[0.22em] text-amber-300">
              {room.roomCode}
            </span>
            <button
              onClick={handleCopyCode}
              className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              {copied ? t(lang, 'copied') : t(lang, 'copyCode')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {/* Mafia Phase Timer Selector (30s / 1m / 2m) set by room creator */}
          {room.gameType === 'mafia' ? (
            <div className="flex items-center gap-1.5 px-2 py-1 bg-black/40 border border-white/[0.08] rounded-xl">
              <Clock size={14} className="text-rose-300 ml-1 shrink-0" />
              <span className="text-[11px] text-slate-400 hidden md:inline mr-0.5 whitespace-nowrap">
                {t(lang, 'mafiaTimerLabel')}
              </span>
              {([
                { value: 30, label: t(lang, 'sec30') },
                { value: 60, label: t(lang, 'min1') },
                { value: 120, label: t(lang, 'min2') },
              ] as Array<{ value: MafiaTimerOption; label: string }>).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => {
                    soundFX.playClick();
                    onSetMafiaTimer(opt.value);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    room.mafiaTimerSec === opt.value
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}

          {/* Game Switcher (Host can toggle UNO / MAFIA in Lobby) */}
          <div className="flex items-center gap-1.5 p-1 bg-black/40 border border-white/[0.08] rounded-xl">
            <button
              disabled={!isHost}
              onClick={() => onSwitchGameType('uno')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                room.gameType === 'uno'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
            >
              {t(lang, 'unoName')}
            </button>
            <button
              disabled={!isHost}
              onClick={() => onSwitchGameType('mafia')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                room.gameType === 'mafia'
                  ? 'bg-rose-500 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
            >
              {t(lang, 'mafiaName')}
            </button>
          </div>
        </div>
      </div>

      {/* Room Music Player (Host selects music from phone for all players) */}
      <RoomMusicBar lang={lang} isHost={isHost} music={musicControls} variant="card" />

      {/* Players & Bot Controls */}
      <div className="bg-[#111720] border border-white/[0.08] rounded-2xl p-4 sm:p-5 flex-1 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-amber-400" />
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-100">
              {t(lang, 'playersCount')}
            </h2>
            <span className="font-mono-num text-sm text-slate-400">
              {playerCount} / 20
            </span>
          </div>

          {isHost ? (
            <div className="flex flex-wrap items-center gap-2">
              {botsNeededForFour > 0 ? (
                <button
                  onClick={() => {
                    soundFX.playClick();
                    onAddBot(botsNeededForFour);
                  }}
                  className="h-10 px-3.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Bot size={15} />
                  {t(lang, 'fillBots')}
                </button>
              ) : null}

              <button
                disabled={playerCount >= 20}
                onClick={() => {
                  soundFX.playClick();
                  onAddBot(1);
                }}
                className="h-10 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={15} />
                {t(lang, 'addBot')}
              </button>

              <button
                disabled={playerCount >= 18}
                onClick={() => {
                  soundFX.playClick();
                  onAddBot(3);
                }}
                className="h-10 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/10 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={15} />
                {t(lang, 'addThreeBots')}
              </button>
            </div>
          ) : null}
        </div>

        {/* Players Grid (scales cleanly up to 20 seats on all phone widths) */}
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 mb-5">
          {room.players.map((p) => (
            <div
              key={p.id}
              className={`rounded-xl p-2.5 sm:p-3 border flex items-center justify-between gap-2 ${
                p.id === myPlayerId
                  ? 'bg-amber-500/10 border-amber-400/40'
                  : 'bg-black/30 border-white/[0.07]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {p.name}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {p.isHost
                      ? t(lang, 'hostLabel')
                      : p.isBot
                      ? t(lang, 'botLabel')
                      : p.id === myPlayerId
                      ? t(lang, 'youLabel')
                      : 'Player'}
                  </div>
                </div>
              </div>

              {isHost && p.isBot ? (
                <button
                  onClick={() => onRemoveBot(p.id)}
                  aria-label={t(lang, 'removeBot')}
                  className="w-9 h-9 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              ) : null}
            </div>
          ))}
        </div>

        {/* Footer Action */}
        <div className="mt-auto pt-3 border-t border-white/[0.07] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            {playerCount < 4 ? t(lang, 'minPlayersHint') : `${room.gameType.toUpperCase()} · ${playerCount} players`}
          </div>

          {isHost ? (
            <button
              disabled={!canStart}
              onClick={() => {
                soundFX.playTurnChime();
                onStartGame();
              }}
              className="w-full sm:w-auto h-12 px-8 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:pointer-events-none text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play size={17} />
              {t(lang, 'startGame')}
            </button>
          ) : (
            <div className="text-sm font-medium text-amber-300">
              {t(lang, 'waitingForHost')}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
