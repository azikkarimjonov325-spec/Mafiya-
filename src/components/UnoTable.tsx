import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Eye, Hand, Layers, RefreshCw, RotateCcw, Trophy } from 'lucide-react';
import { Language, UnoCard, UnoClientState, UnoColor } from '../types/game';
import { getColorLabel, t, TranslationKey } from '../i18n/translations';
import { isCardPlayable, UNO_TURN_DURATION_MS } from '../games/unoEngine';
import { PlayerAvatar } from './Avatars';
import { COLOR_DOT_BG, UnoCardView } from './UnoCardView';
import { soundFX } from '../utils/sound';

interface UnoTableProps {
  lang: Language;
  myPlayerId: string;
  isHost: boolean;
  state: UnoClientState;
  clockOffset: number;
  onPlayCard: (cardId: string, chosenColor?: UnoColor) => void;
  onDrawCard: () => void;
  onPressUno: () => void;
  onPressCatch: (targetId: string) => void;
  onSpectate: () => void;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

const UNO_COLORS: UnoColor[] = ['red', 'blue', 'green', 'yellow'];

export const UnoTable: React.FC<UnoTableProps> = ({
  lang,
  myPlayerId,
  isHost,
  state,
  clockOffset,
  onPlayCard,
  onDrawCard,
  onPressUno,
  onPressCatch,
  onSpectate,
  onPlayAgain,
  onReturnLobby,
}) => {
  const [now, setNow] = useState(Date.now());
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const prevTurnIdRef = useRef<string | null>(null);
  const prevTopCardIdRef = useRef<string | null>(null);
  const prevPhaseRef = useRef<string>(state.phase);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  const activePlayer = state.players[state.currentTurnIndex];
  const isMyTurn = state.phase === 'PLAYING' && activePlayer?.id === myPlayerId;
  const me = state.players.find((p) => p.id === myPlayerId);
  const isSpectating = !me;

  // Audio cues on turn change, card play, win
  useEffect(() => {
    if (activePlayer && activePlayer.id !== prevTurnIdRef.current) {
      if (activePlayer.id === myPlayerId && state.phase === 'PLAYING') {
        soundFX.playTurnChime();
      }
      prevTurnIdRef.current = activePlayer.id;
    }
  }, [activePlayer, myPlayerId, state.phase]);

  useEffect(() => {
    if (state.topCard.id !== prevTopCardIdRef.current) {
      if (prevTopCardIdRef.current !== null) {
        soundFX.playCardSlide();
      }
      prevTopCardIdRef.current = state.topCard.id;
    }
  }, [state.topCard.id]);

  useEffect(() => {
    if (state.phase === 'GAME_OVER' && prevPhaseRef.current !== 'GAME_OVER') {
      soundFX.playWinFanfare();
    }
    prevPhaseRef.current = state.phase;
  }, [state.phase]);

  const syncedNow = now + clockOffset;
  const remainingMs = Math.max(0, state.turnDeadline - syncedNow);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const timerPct = Math.min(100, (remainingMs / UNO_TURN_DURATION_MS) * 100);

  // Sound tick on last 4 seconds of my turn
  useEffect(() => {
    if (isMyTurn && remainingSec > 0 && remainingSec <= 4) {
      soundFX.playTimerTick();
    }
  }, [isMyTurn, remainingSec]);

  const playableIds = useMemo(() => {
    const set = new Set<string>();
    if (!isMyTurn) return set;
    for (const c of state.myHand) {
      if (isCardPlayable(c, state)) set.add(c.id);
    }
    return set;
  }, [isMyTurn, state]);

  const vulnerableTargets = state.players.filter(
    (p) => p.id !== myPlayerId && p.vulnerableToCatch
  );

  const canShoutUno = Boolean(me && me.cardCount <= 2 && !me.saidUno && state.phase === 'PLAYING');

  const handleCardTap = (card: UnoCard) => {
    if (!isMyTurn || !playableIds.has(card.id)) return;
    if (card.color === 'wild') {
      soundFX.playClick();
      setPendingWildCard(card);
    } else {
      onPlayCard(card.id);
    }
  };

  const handleChooseWildColor = (color: UnoColor) => {
    if (!pendingWildCard) return;
    onPlayCard(pendingWildCard.id, color);
    setPendingWildCard(null);
  };

  const winner = state.players.find((p) => p.id === state.winnerId);

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-between casino-felt overflow-hidden select-none">
      {/* TOP ZONE: Compact Scrollable Player Ring (handles 4–20 players cleanly) */}
      <div className="w-full safe-px pt-2 pb-1.5 border-b border-white/[0.06] bg-black/25 shrink-0">
        <div className="max-w-6xl mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {state.players.map((p, idx) => {
            const isTurn = idx === state.currentTurnIndex && state.phase === 'PLAYING';
            return (
              <div
                key={p.id}
                className={`relative shrink-0 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 border flex items-center gap-1.5 sm:gap-2 transition-all ${
                  isTurn
                    ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/10'
                    : p.vulnerableToCatch
                    ? 'bg-rose-500/15 border-rose-400/70'
                    : 'bg-[#121922]/85 border-white/[0.08]'
                }`}
              >
                <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="xs" />
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-semibold text-slate-100 max-w-[68px] sm:max-w-[78px] truncate">
                    {p.id === myPlayerId ? t(lang, 'youLabel') : p.name}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono-num text-slate-300">
                    <span>{p.cardCount}</span>
                    {p.saidUno && p.cardCount <= 2 ? (
                      <span className="text-[10px] font-bold text-amber-300">UNO!</span>
                    ) : null}
                  </div>
                </div>

                {/* Catch Button directly on vulnerable player */}
                {p.vulnerableToCatch && p.id !== myPlayerId ? (
                  <button
                    onClick={() => {
                      soundFX.playUnoShout();
                      onPressCatch(p.id);
                    }}
                    className="ml-1 h-7 px-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer animate-bounce"
                  >
                    <Hand size={12} />
                    {t(lang, 'catchShort')}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* MAIN PLAY AREA (Supports Portrait stack & Landscape split) */}
      <div className="flex-1 flex flex-col landscape-uno-layout short-portrait-compact justify-between max-w-6xl w-full mx-auto safe-px py-2 sm:py-4 gap-2 sm:gap-3 min-h-0">
        {/* CENTER CASINO TABLE */}
        <div className="flex-1 landscape-uno-center flex flex-col items-center justify-center relative rounded-2xl sm:rounded-3xl felt-ring bg-emerald-950/25 border border-white/[0.08] p-2.5 sm:p-5 min-h-0 overflow-hidden">
          {/* Top Table Meta Strip */}
          <div className="w-full flex items-center justify-between gap-2 text-xs text-slate-300 mb-2">
            <div className="flex items-center gap-2">
              <span className={`w-3 h-3 rounded-full ${COLOR_DOT_BG[state.activeColor]} ring-2 ring-white/40`} />
              <span className="font-semibold">{getColorLabel(lang, state.activeColor)}</span>
              <span className="text-slate-500">·</span>
              <span className="flex items-center gap-1 text-slate-400">
                <RefreshCw
                  size={12}
                  className={state.direction === 1 ? '' : '-scale-x-100'}
                />
                {state.direction === 1 ? 'CW' : 'CCW'}
              </span>
            </div>

            <div className="flex items-center gap-2 font-mono-num text-slate-400">
              <Layers size={13} />
              <span>{t(lang, 'decksUsed', { count: state.deckDecksUsed })}</span>
            </div>
          </div>

          {/* Turn Status & 15s Timer Bar */}
          <div className="w-full max-w-sm mb-3">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className={`font-semibold ${isMyTurn ? 'text-amber-300' : 'text-slate-300'}`}>
                {isMyTurn
                  ? t(lang, 'yourTurn')
                  : t(lang, 'waitingTurn', { name: activePlayer?.name || '' })}
              </span>
              <span className={`font-mono-num font-bold ${remainingSec <= 5 ? 'text-rose-400' : 'text-slate-300'}`}>
                {remainingSec}s
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-black/50 overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  remainingSec <= 5 ? 'bg-rose-500' : isMyTurn ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          </div>

          {/* Stacking Alert */}
          {state.pendingDraw > 0 ? (
            <div className="mb-2.5 px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold flex items-center gap-1.5">
              <AlertTriangle size={14} className="text-rose-400" />
              {t(lang, 'stackWarning', {
                count: state.pendingDraw,
                type: state.pendingDrawType === 'wild4' ? '4' : '2',
              })}
            </div>
          ) : null}

          {/* Draw Pile + Discard Pile */}
          <div className="flex items-center justify-center gap-4 sm:gap-8 my-0.5 short-portrait-piles landscape-uno-piles">
            {/* Draw Deck */}
            <button
              type="button"
              disabled={!isMyTurn}
              onClick={() => {
                soundFX.playCardDraw();
                onDrawCard();
              }}
              className={`relative w-[72px] h-[104px] min-[390px]:w-20 min-[390px]:h-28 sm:w-24 sm:h-36 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 border-2 ${
                isMyTurn
                  ? 'border-amber-400/80 hover:-translate-y-1 active:scale-95 cursor-pointer shadow-xl shadow-amber-500/10'
                  : 'border-white/20 opacity-80 cursor-not-allowed'
              } flex flex-col items-center justify-center transition-all`}
            >
              <div className="w-10 h-14 min-[390px]:w-12 min-[390px]:h-16 sm:w-14 sm:h-20 rounded-xl bg-rose-600/90 border border-white/40 flex items-center justify-center -rotate-6 shadow-inner">
                <span className="font-display font-black text-white text-xs sm:text-base">UNO</span>
              </div>
              <span className="mt-1 font-mono-num text-[10px] sm:text-[11px] font-bold text-slate-300">
                {state.pendingDraw > 0 && isMyTurn
                  ? t(lang, 'takePenalty', { count: state.pendingDraw })
                  : `${state.deckCount}`}
              </span>
            </button>

            {/* Discard Pile */}
            <div key={state.topCard.id} className="animate-discard-snap">
              <UnoCardView card={state.topCard} size="lg" />
            </div>
          </div>

          {/* Last Event + Action Buttons (UNO / Catch) */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2 mt-2.5 pt-2 border-t border-white/[0.06]">
            <div className="text-xs text-slate-300 truncate max-w-[240px] sm:max-w-md">
              {state.lastEvent
                ? t(lang, state.lastEvent.key as TranslationKey, state.lastEvent.params)
                : ''}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              {vulnerableTargets.length > 0 ? (
                <button
                  onClick={() => {
                    soundFX.playUnoShout();
                    onPressCatch(vulnerableTargets[0].id);
                  }}
                  className="h-10 px-4 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-lg shadow-rose-500/30 cursor-pointer animate-pulse"
                >
                  <Hand size={15} />
                  {t(lang, 'catchButton')}
                </button>
              ) : null}

              {canShoutUno ? (
                <button
                  onClick={() => {
                    soundFX.playUnoShout();
                    onPressUno();
                  }}
                  className="h-10 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wide shadow-lg shadow-amber-500/40 cursor-pointer animate-bounce"
                >
                  {t(lang, 'unoButton')}
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* BOTTOM ZONE: Fanned-out Playable Player Hand or Spectator Watch Panel */}
        {isSpectating ? (
          <div className="landscape-uno-hand bg-[#0D131A]/90 border border-amber-400/25 rounded-2xl p-3.5 sm:p-4 safe-pb flex flex-col items-center justify-center text-center gap-1.5 shrink-0">
            <div className="flex items-center gap-2 text-amber-300 font-display text-sm font-bold">
              <Eye size={16} />
              <span>{t(lang, 'spectatingBadge')}</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 max-w-md">
              {t(lang, 'watchingUntilOver')}
            </p>
          </div>
        ) : (
          <div className="landscape-uno-hand bg-[#0D131A]/90 border border-white/[0.08] rounded-2xl p-2 sm:p-3.5 safe-pb flex flex-col justify-center shrink-0">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1.5 px-1">
              <span>
                {t(lang, 'youLabel')} · {t(lang, 'cardsLeft', { count: state.myHand.length })}
              </span>

              <div className="flex items-center gap-3">
                {isMyTurn ? (
                  <button
                    onClick={() => {
                      soundFX.playCardDraw();
                      onDrawCard();
                    }}
                    className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer py-0.5 px-1.5"
                  >
                    {state.pendingDraw > 0
                      ? t(lang, 'takePenalty', { count: state.pendingDraw })
                      : t(lang, 'drawCard')}
                  </button>
                ) : null}

                {state.phase === 'PLAYING' && state.players.length >= 2 ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.playClick();
                      onSpectate();
                    }}
                    title={t(lang, 'stepOutWatch')}
                    className="text-slate-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer py-0.5 px-1.5 transition-colors"
                  >
                    <Eye size={13} />
                    <span className="hidden sm:inline">{t(lang, 'stepOutWatch')}</span>
                  </button>
                ) : null}
              </div>
            </div>

            {/* Fanned cards with horizontal scroll for 10+ cards */}
            <div className="flex items-end justify-start sm:justify-center overflow-x-auto no-scrollbar pt-2.5 pb-1 px-2 min-h-[96px] min-[390px]:min-h-[110px] sm:min-h-[128px]">
              {state.myHand.map((card, idx) => {
                const total = state.myHand.length;
                const center = (total - 1) / 2;
                const offset = idx - center;
                const angle = total <= 10 ? offset * 2.2 : offset * 1.1;
                const yShift = Math.abs(offset) * 1.4;
                const playable = playableIds.has(card.id);

                return (
                  <div
                    key={card.id}
                    className="-ml-3.5 first:ml-0 transition-transform animate-card-in"
                    style={{
                      transform: `rotate(${angle}deg) translateY(${yShift}px)`,
                      zIndex: playable ? 20 + idx : idx,
                    }}
                  >
                    <UnoCardView
                      card={card}
                      size="md"
                      playable={playable}
                      dimmed={isMyTurn && !playable}
                      onClick={playable ? () => handleCardTap(card) : undefined}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* WILD COLOR PICKER MODAL */}
      {pendingWildCard ? (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-[#111720] border border-white/10 rounded-2xl p-5 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-center text-white mb-4">
              {t(lang, 'chooseColor')}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {UNO_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => handleChooseWildColor(c)}
                  className={`h-16 rounded-xl ${COLOR_DOT_BG[c]} text-white ${
                    c === 'yellow' ? 'text-slate-950' : ''
                  } font-bold text-sm shadow-lg active:scale-95 transition-transform cursor-pointer`}
                >
                  {getColorLabel(lang, c)}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* GAME OVER MODAL */}
      {state.phase === 'GAME_OVER' ? (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#111720] border border-amber-400/30 rounded-2xl p-6 text-center shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center mx-auto mb-4">
              <Trophy size={32} className="text-amber-300" />
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white mb-5">
              {t(lang, 'unoWinner', { name: winner?.name || '' })}
            </h2>

            <div className="space-y-1.5 max-h-48 overflow-y-auto mb-5 text-left">
              {[...state.players]
                .sort((a, b) => a.cardCount - b.cardCount)
                .map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="xs" />
                      <span className="text-sm font-medium text-slate-100 truncate">{p.name}</span>
                    </div>
                    <span className="font-mono-num text-xs text-slate-400">
                      {t(lang, 'cardsLeft', { count: p.cardCount })}
                    </span>
                  </div>
                ))}
            </div>

            {isHost ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={onReturnLobby}
                  className="h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 font-semibold text-sm cursor-pointer"
                >
                  {t(lang, 'returnLobby')}
                </button>
                <button
                  onClick={onPlayAgain}
                  className="h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={15} />
                  {t(lang, 'playAgain')}
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-400">{t(lang, 'waitingForHost')}</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
