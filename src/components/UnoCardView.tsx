import React from 'react';
import { Ban, RefreshCw, Sparkles } from 'lucide-react';
import { UnoCard, UnoColor, UnoWildColor } from '../types/game';

const COLOR_STYLES: Record<UnoWildColor, { bg: string; border: string; accent: string }> = {
  red: {
    bg: 'bg-gradient-to-br from-rose-500 to-red-700',
    border: 'border-white/90',
    accent: 'text-rose-100',
  },
  blue: {
    bg: 'bg-gradient-to-br from-sky-500 to-blue-700',
    border: 'border-white/90',
    accent: 'text-sky-100',
  },
  green: {
    bg: 'bg-gradient-to-br from-emerald-500 to-green-700',
    border: 'border-white/90',
    accent: 'text-emerald-100',
  },
  yellow: {
    bg: 'bg-gradient-to-br from-amber-400 to-yellow-600',
    border: 'border-white/90',
    accent: 'text-amber-950',
  },
  wild: {
    bg: 'bg-gradient-to-br from-slate-800 via-slate-900 to-black',
    border: 'border-amber-300/90',
    accent: 'text-white',
  },
};

export const COLOR_DOT_BG: Record<UnoColor, string> = {
  red: 'bg-rose-500',
  blue: 'bg-sky-500',
  green: 'bg-emerald-500',
  yellow: 'bg-amber-400',
};

function renderSymbol(value: UnoCard['value'], size: 'sm' | 'md' | 'lg') {
  const iconSize = size === 'sm' ? 16 : size === 'md' ? 24 : 30;
  switch (value) {
    case 'skip':
      return <Ban size={iconSize} strokeWidth={2.6} />;
    case 'reverse':
      return <RefreshCw size={iconSize} strokeWidth={2.6} />;
    case 'draw2':
      return <span className="font-display font-black tracking-tighter">+2</span>;
    case 'wild4':
      return <span className="font-display font-black tracking-tighter">+4</span>;
    case 'wild':
      return <Sparkles size={iconSize} strokeWidth={2.3} />;
    default:
      return <span className="font-display font-black">{value}</span>;
  }
}

function cornerLabel(value: UnoCard['value']): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild4':
      return '+4';
    case 'wild':
      return 'W';
    default:
      return value;
  }
}

interface UnoCardViewProps {
  card: UnoCard;
  size?: 'sm' | 'md' | 'lg';
  playable?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
  className?: string;
}

export const UnoCardView: React.FC<UnoCardViewProps> = ({
  card,
  size = 'md',
  playable = false,
  dimmed = false,
  onClick,
  style,
  className = '',
}) => {
  const palette = COLOR_STYLES[card.color];

  const dims = {
    sm: 'w-12 h-[72px] text-lg rounded-xl',
    md: 'w-[58px] h-[86px] min-[390px]:w-16 min-[390px]:h-24 sm:w-[74px] sm:h-[108px] text-xl sm:text-3xl rounded-xl',
    lg: 'w-[72px] h-[104px] min-[390px]:w-20 min-[390px]:h-28 sm:w-24 sm:h-36 text-2xl min-[390px]:text-3xl sm:text-4xl rounded-2xl',
  }[size];

  const isWild = card.color === 'wild';
  const textColor = card.color === 'yellow' ? 'text-slate-950' : 'text-white';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      style={style}
      className={`relative select-none ${dims} ${palette.bg} border-2 ${palette.border} ${textColor} shadow-xl flex flex-col items-center justify-center transition-all duration-150 shrink-0 ${
        playable
          ? 'cursor-pointer hover:-translate-y-3 active:scale-95 ring-2 ring-amber-300/90 shadow-amber-500/20'
          : dimmed
          ? 'opacity-45 saturate-75 cursor-not-allowed'
          : 'cursor-default'
      } ${className}`}
    >
      {/* Inner oval frame */}
      <div className="absolute inset-1.5 rounded-lg border border-white/25 pointer-events-none" />

      {/* Top-left corner */}
      <span className="absolute top-1 left-1.5 text-[11px] sm:text-xs font-extrabold leading-none">
        {cornerLabel(card.value)}
      </span>

      {/* Center emblem */}
      <div className="relative z-10 flex items-center justify-center">
        {isWild ? (
          <div className="flex flex-col items-center gap-1">
            <div className="grid grid-cols-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden border border-white/70 rotate-12">
              <div className="bg-rose-500" />
              <div className="bg-sky-500" />
              <div className="bg-amber-400" />
              <div className="bg-emerald-500" />
            </div>
            {card.value === 'wild4' ? (
              <span className="text-xs sm:text-sm font-black leading-none">+4</span>
            ) : null}
          </div>
        ) : (
          renderSymbol(card.value, size)
        )}
      </div>

      {/* Bottom-right corner */}
      <span className="absolute bottom-1 right-1.5 text-[11px] sm:text-xs font-extrabold leading-none rotate-180">
        {cornerLabel(card.value)}
      </span>
    </button>
  );
};
