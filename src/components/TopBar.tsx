import React from 'react';
import { BookOpen, LogOut, Music, User, Volume2, VolumeX } from 'lucide-react';
import { Language, PlayerProfile } from '../types/game';
import { t } from '../i18n/translations';
import { PlayerAvatar } from './Avatars';

interface TopBarProps {
  profile: PlayerProfile;
  inRoom: boolean;
  roomCode?: string;
  showMusicButton?: boolean;
  musicPlaying?: boolean;
  musicNeedsUnlock?: boolean;
  onToggleSound: () => void;
  onChangeLang: (lang: Language) => void;
  onOpenProfile: () => void;
  onOpenRules: () => void;
  onOpenMusic?: () => void;
  onLeaveRoom?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  profile,
  inRoom,
  roomCode,
  showMusicButton,
  musicPlaying,
  musicNeedsUnlock,
  onToggleSound,
  onChangeLang,
  onOpenProfile,
  onOpenRules,
  onOpenMusic,
  onLeaveRoom,
}) => {
  const langs: Language[] = ['uz', 'ru', 'en'];

  return (
    <header className="sticky top-0 z-40 h-12 sm:h-14 landscape-compact-header w-full bg-[#0B1016]/90 backdrop-blur-md border-b border-white/[0.08] safe-px sm:px-6 flex items-center justify-between gap-1.5 sm:gap-3 shrink-0">
      {/* Zone 1: Brand or Room Exit */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
        {inRoom && onLeaveRoom ? (
          <button
            onClick={onLeaveRoom}
            className="h-9 px-2 sm:px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={t(profile.lang, 'leaveRoom')}
          >
            <LogOut size={15} />
            <span className="hidden sm:inline">{t(profile.lang, 'leaveRoom')}</span>
          </button>
        ) : null}

        <span
          className={`font-display text-sm sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 ${
            inRoom ? 'hidden sm:inline' : ''
          }`}
        >
          {t(profile.lang, 'appTitle')}
        </span>

        {inRoom && roomCode ? (
          <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-300 tracking-wider whitespace-nowrap shrink-0">
            <span className="hidden sm:inline">· </span>
            {roomCode}
          </span>
        ) : null}
      </div>

      {/* Zone 2: Compact Language Switcher & Controls */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <div className="flex items-center bg-white/[0.04] border border-white/[0.07] rounded-lg p-0.5">
          {langs.map((l) => (
            <button
              key={l}
              onClick={() => onChangeLang(l)}
              className={`px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px] font-semibold uppercase rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                profile.lang === l
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        {inRoom && showMusicButton && onOpenMusic ? (
          <button
            onClick={onOpenMusic}
            aria-label={t(profile.lang, 'roomMusic')}
            title={t(profile.lang, 'roomMusic')}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              musicNeedsUnlock
                ? 'bg-amber-500 border-amber-400 text-slate-950 animate-pulse'
                : musicPlaying
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.07] text-slate-300'
            }`}
          >
            <Music size={15} />
          </button>
        ) : null}

        <button
          onClick={onToggleSound}
          aria-label={t(profile.lang, 'sound')}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] flex items-center justify-center text-slate-300 transition-colors cursor-pointer"
        >
          {profile.muted ? <VolumeX size={15} className="text-slate-500" /> : <Volume2 size={15} className="text-emerald-400" />}
        </button>

        <button
          onClick={onOpenRules}
          aria-label={t(profile.lang, 'rules')}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] flex items-center justify-center text-slate-300 transition-colors cursor-pointer"
        >
          <BookOpen size={15} />
        </button>
      </div>

      {/* Zone 3: Profile Action */}
      <button
        onClick={onOpenProfile}
        aria-label={t(profile.lang, 'profile')}
        className="h-8 sm:h-9 pl-1 pr-2 sm:pl-1.5 sm:pr-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] flex items-center gap-1.5 sm:gap-2 transition-colors shrink-0 cursor-pointer"
      >
        <PlayerAvatar avatarId={profile.avatarId} size="xs" />
        <span className="hidden sm:inline text-xs font-medium text-slate-200 max-w-[90px] truncate">
          {profile.nickname}
        </span>
        <User size={13} className="text-slate-400" />
      </button>
    </header>
  );
};
