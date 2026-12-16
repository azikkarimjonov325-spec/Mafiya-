import React from 'react';
import {
  Crown,
  Flame,
  Shield,
  Sparkles,
  Ghost,
  Compass,
  Gem,
  Moon,
  Sun,
  Zap,
  Anchor,
  Feather,
  Cpu,
  Skull,
  Search,
  HeartPulse,
  EyeOff,
  Users,
} from 'lucide-react';
import { MafiaRole } from '../types/game';

export interface AvatarOption {
  id: string;
  bg: string;
  ring: string;
  iconColor: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'crown', bg: 'bg-amber-500/20', ring: 'border-amber-400/50', iconColor: 'text-amber-300' },
  { id: 'flame', bg: 'bg-rose-500/20', ring: 'border-rose-400/50', iconColor: 'text-rose-300' },
  { id: 'shield', bg: 'bg-emerald-500/20', ring: 'border-emerald-400/50', iconColor: 'text-emerald-300' },
  { id: 'gem', bg: 'bg-sky-500/20', ring: 'border-sky-400/50', iconColor: 'text-sky-300' },
  { id: 'moon', bg: 'bg-indigo-500/20', ring: 'border-indigo-400/50', iconColor: 'text-indigo-300' },
  { id: 'sun', bg: 'bg-orange-500/20', ring: 'border-orange-400/50', iconColor: 'text-orange-300' },
  { id: 'zap', bg: 'bg-yellow-500/20', ring: 'border-yellow-400/50', iconColor: 'text-yellow-300' },
  { id: 'compass', bg: 'bg-teal-500/20', ring: 'border-teal-400/50', iconColor: 'text-teal-300' },
  { id: 'ghost', bg: 'bg-slate-500/25', ring: 'border-slate-400/50', iconColor: 'text-slate-200' },
  { id: 'anchor', bg: 'bg-cyan-500/20', ring: 'border-cyan-400/50', iconColor: 'text-cyan-300' },
  { id: 'feather', bg: 'bg-violet-500/20', ring: 'border-violet-400/50', iconColor: 'text-violet-300' },
  { id: 'sparkles', bg: 'bg-fuchsia-500/20', ring: 'border-fuchsia-400/50', iconColor: 'text-fuchsia-300' },
];

export const PlayerAvatar: React.FC<{
  avatarId: string;
  isBot?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ avatarId, isBot = false, size = 'md', className = '' }) => {
  const opt = AVATAR_OPTIONS.find((a) => a.id === avatarId) || AVATAR_OPTIONS[0];

  const dims = {
    xs: 'w-7 h-7',
    sm: 'w-9 h-9',
    md: 'w-11 h-11',
    lg: 'w-14 h-14',
  }[size];

  const iconSize = {
    xs: 14,
    sm: 17,
    md: 20,
    lg: 26,
  }[size];

  const renderIcon = () => {
    if (isBot) return <Cpu size={iconSize} />;
    switch (avatarId) {
      case 'crown':
        return <Crown size={iconSize} />;
      case 'flame':
        return <Flame size={iconSize} />;
      case 'shield':
        return <Shield size={iconSize} />;
      case 'gem':
        return <Gem size={iconSize} />;
      case 'moon':
        return <Moon size={iconSize} />;
      case 'sun':
        return <Sun size={iconSize} />;
      case 'zap':
        return <Zap size={iconSize} />;
      case 'compass':
        return <Compass size={iconSize} />;
      case 'ghost':
        return <Ghost size={iconSize} />;
      case 'anchor':
        return <Anchor size={iconSize} />;
      case 'feather':
        return <Feather size={iconSize} />;
      default:
        return <Sparkles size={iconSize} />;
    }
  };

  return (
    <div
      className={`${dims} rounded-xl border ${isBot ? 'bg-slate-800 border-slate-600/70 text-slate-300' : `${opt.bg} ${opt.ring} ${opt.iconColor}`} flex items-center justify-center shrink-0 ${className}`}
    >
      {renderIcon()}
    </div>
  );
};

export const RoleEmblem: React.FC<{
  role: MafiaRole;
  size?: number;
}> = ({ role, size = 28 }) => {
  switch (role) {
    case 'don':
      return <Crown size={size} className="text-amber-400" />;
    case 'mafia':
      return <Skull size={size} className="text-rose-400" />;
    case 'sheriff':
      return <Search size={size} className="text-sky-400" />;
    case 'doctor':
      return <HeartPulse size={size} className="text-emerald-400" />;
    case 'maniac':
      return <Flame size={size} className="text-orange-400" />;
    case 'blocker':
      return <EyeOff size={size} className="text-violet-400" />;
    default:
      return <Users size={size} className="text-slate-300" />;
  }
};

export const ROLE_COLORS: Record<MafiaRole, { border: string; bg: string; text: string }> = {
  don: { border: 'border-amber-500/50', bg: 'bg-amber-950/50', text: 'text-amber-300' },
  mafia: { border: 'border-rose-500/50', bg: 'bg-rose-950/50', text: 'text-rose-300' },
  sheriff: { border: 'border-sky-500/50', bg: 'bg-sky-950/50', text: 'text-sky-300' },
  doctor: { border: 'border-emerald-500/50', bg: 'bg-emerald-950/50', text: 'text-emerald-300' },
  maniac: { border: 'border-orange-500/50', bg: 'bg-orange-950/50', text: 'text-orange-300' },
  blocker: { border: 'border-violet-500/50', bg: 'bg-violet-950/50', text: 'text-violet-300' },
  citizen: { border: 'border-slate-600/50', bg: 'bg-slate-900/80', text: 'text-slate-200' },
};
