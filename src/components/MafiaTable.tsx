import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  FastForward,
  MessageSquare,
  Moon,
  RotateCcw,
  Send,
  ShieldAlert,
  Skull,
  Sun,
  Trophy,
  Vote,
} from 'lucide-react';
import { Language, MafiaClientState } from '../types/game';
import {
  MAFIA_REVEAL_MS,
  hasNightAction,
  isMafiaTeam,
} from '../games/mafiaEngine';
import { getRoleDesc, getRoleName, t, TranslationKey } from '../i18n/translations';
import { PlayerAvatar, ROLE_COLORS, RoleEmblem } from './Avatars';
import { soundFX } from '../utils/sound';

interface MafiaTableProps {
  lang: Language;
  myPlayerId: string;
  isHost: boolean;
  state: MafiaClientState;
  clockOffset: number;
  onAckRole: () => void;
  onNightTarget: (targetId: string) => void;
  onSendChat: (text: string) => void;
  onQuickAccusation: (kind: 'suspect' | 'innocent' | 'vote', targetId?: string) => void;
  onSkipDay: () => void;
  onVote: (targetId: string) => void;
  onSpectate: () => void;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export const MafiaTable: React.FC<MafiaTableProps> = ({
  lang,
  myPlayerId,
  isHost,
  state,
  clockOffset,
  onAckRole,
  onNightTarget,
  onSendChat,
  onQuickAccusation,
  onSkipDay,
  onVote,
  onSpectate,
  onPlayAgain,
  onReturnLobby,
}) => {
  const [now, setNow] = useState(Date.now());
  const [cardFlipped, setCardFlipped] = useState(false);
  const [chatText, setChatText] = useState('');
  const [accuseTargetId, setAccuseTargetId] = useState<string>('');
  const prevPhaseRef = useRef(state.phase);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  // Audio cues for phase transitions
  useEffect(() => {
    if (state.phase !== prevPhaseRef.current) {
      if (state.phase === 'NIGHT') soundFX.playNightBell();
      else if (state.phase === 'DAY_DISCUSSION') soundFX.playDayChime();
      else if (state.phase === 'VOTING') soundFX.playTurnChime();
      else if (state.phase === 'GAME_OVER') soundFX.playWinFanfare();
      prevPhaseRef.current = state.phase;
    }
  }, [state.phase]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.chat.length]);

  const syncedNow = now + clockOffset;
  const remainingMs = Math.max(0, state.phaseDeadline - syncedNow);
  const remainingSec = Math.ceil(remainingMs / 1000);

  const phaseMaxMs =
    state.phase === 'ROLE_REVEAL'
      ? MAFIA_REVEAL_MS
      : state.phaseDurationMs || 60000;
  const timerPct = Math.min(100, (remainingMs / phaseMaxMs) * 100);

  const me = state.players.find((p) => p.id === myPlayerId);
  const amAlive = Boolean(me?.alive);
  const alivePlayers = state.players.filter((p) => p.alive);
  const rolePalette = ROLE_COLORS[state.myRole];
  const hasAcked = state.roleRevealAckIds.includes(myPlayerId);

  // Default accusation target
  useEffect(() => {
    if (!accuseTargetId || !alivePlayers.some((p) => p.id === accuseTargetId && p.id !== myPlayerId)) {
      const firstOther = alivePlayers.find((p) => p.id !== myPlayerId);
      if (firstOther) setAccuseTargetId(firstOther.id);
    }
  }, [alivePlayers, accuseTargetId, myPlayerId]);

  const voteCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const target of Object.values(state.votes)) {
      counts[target] = (counts[target] || 0) + 1;
    }
    return counts;
  }, [state.votes]);

  // ROLE REVEAL PHASE (3D Flip Card — spectators see waiting watch card)
  if (state.phase === 'ROLE_REVEAL') {
    if (!amAlive) {
      return (
        <div className="flex-1 mafia-noir-felt flex flex-col items-center justify-center p-4 text-center select-none">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center mb-4">
            <Eye size={30} className="text-amber-300" />
          </div>
          <div className="font-display text-lg font-bold text-white mb-1">
            {t(lang, 'spectatingBadge')} · {remainingSec}s
          </div>
          <p className="text-sm text-slate-300 max-w-sm">
            {t(lang, 'watchingUntilOver')}
          </p>
        </div>
      );
    }

    return (
      <div className="flex-1 mafia-noir-felt flex flex-col items-center justify-center p-4 select-none">
        <div className="text-xs font-mono-num text-slate-400 mb-2">
          {t(lang, 'roleRevealTitle')} · {remainingSec}s
        </div>

        <div
          onClick={() => {
            if (!cardFlipped) {
              soundFX.playCardSlide();
              setCardFlipped(true);
            }
          }}
          className="perspective-1000 w-full max-w-[280px] sm:max-w-xs h-72 min-[380px]:h-80 sm:h-96 landscape-role-card cursor-pointer mb-4 sm:mb-6"
        >
          <div
            className={`relative w-full h-full transition-transform duration-500 transform-style-3d ${
              cardFlipped ? 'rotate-y-180' : ''
            }`}
          >
            {/* Card Back */}
            <div className="absolute inset-0 backface-hidden rounded-3xl bg-gradient-to-br from-[#19121B] to-[#0D0A10] border-2 border-rose-500/40 shadow-2xl flex flex-col items-center justify-center p-6 text-center">
              <div className="w-20 h-20 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center mb-4">
                <Skull size={36} className="text-rose-400" />
              </div>
              <h2 className="font-display text-xl font-bold text-white mb-2">
                {t(lang, 'mafiaName')}
              </h2>
              <p className="text-xs text-slate-300">{t(lang, 'tapToFlip')}</p>
            </div>

            {/* Card Front (Revealed Role) */}
            <div
              className={`absolute inset-0 backface-hidden rotate-y-180 rounded-3xl ${rolePalette.bg} border-2 ${rolePalette.border} shadow-2xl flex flex-col items-center justify-center p-6 text-center`}
            >
              <div className="w-20 h-20 rounded-2xl bg-black/40 border border-white/15 flex items-center justify-center mb-4">
                <RoleEmblem role={state.myRole} size={40} />
              </div>
              <h2 className={`font-display text-2xl font-extrabold mb-2 ${rolePalette.text}`}>
                {getRoleName(lang, state.myRole)}
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                {getRoleDesc(lang, state.myRole)}
              </p>
            </div>
          </div>
        </div>

        <button
          disabled={hasAcked}
          onClick={() => {
            soundFX.playClick();
            onAckRole();
          }}
          className="h-12 px-8 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Check size={17} />
          {hasAcked ? t(lang, 'waitingOthers') : t(lang, 'readyBtn')}
        </button>
      </div>
    );
  }

  const phaseLabel =
    state.phase === 'NIGHT'
      ? t(lang, 'phaseNight')
      : state.phase === 'DAY_DISCUSSION'
      ? t(lang, 'phaseDay')
      : state.phase === 'VOTING'
      ? t(lang, 'phaseVoting')
      : t(lang, 'phaseGameOver');

  const isMafiaWin = state.winnerFaction === 'mafia';
  const isManiacWin = state.winnerFaction === 'maniac';

  return (
    <div className="flex-1 mafia-noir-felt flex flex-col max-w-6xl w-full mx-auto safe-px py-2 sm:py-3 safe-pb gap-2.5 sm:gap-3 min-h-0">
      {/* TOP STATUS BAR */}
      <div className="bg-[#121017]/90 border border-white/[0.08] rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-black/40 border border-white/10 flex items-center justify-center shrink-0">
              {state.phase === 'NIGHT' ? (
                <Moon size={17} className="text-indigo-300" />
              ) : state.phase === 'VOTING' ? (
                <Vote size={17} className="text-rose-300" />
              ) : (
                <Sun size={17} className="text-amber-300" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-display text-xs sm:text-base font-bold text-white truncate">
                {phaseLabel} · {t(lang, 'roundLabel', { n: state.round })}
              </div>
              <div className="text-[11px] sm:text-xs text-slate-400 font-mono-num">
                {t(lang, 'aliveCount', { alive: alivePlayers.length, total: state.players.length })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Secret Role Reminder or Spectator Badge */}
            {me ? (
              <div className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl border ${rolePalette.bg} ${rolePalette.border} flex items-center gap-1.5`}>
                <RoleEmblem role={state.myRole} size={14} />
                <span className={`text-[11px] sm:text-xs font-bold max-w-[82px] sm:max-w-none truncate ${rolePalette.text}`}>
                  {getRoleName(lang, state.myRole)}
                </span>
              </div>
            ) : (
              <div className="px-2.5 py-1 rounded-xl border bg-amber-500/15 border-amber-400/35 text-amber-300 flex items-center gap-1.5 text-[11px] sm:text-xs font-bold">
                <Eye size={14} />
                <span>{t(lang, 'spectatingBadge')}</span>
              </div>
            )}

            {amAlive && state.phase !== 'GAME_OVER' && alivePlayers.length >= 2 ? (
              <button
                type="button"
                onClick={() => {
                  soundFX.playClick();
                  onSpectate();
                }}
                title={t(lang, 'stepOutWatch')}
                aria-label={t(lang, 'stepOutWatch')}
                className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-slate-300 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Eye size={14} />
              </button>
            ) : null}

            {state.phase !== 'GAME_OVER' ? (
              <span
                className={`font-mono-num text-base font-extrabold ${
                  remainingSec <= 5 ? 'text-rose-400' : 'text-amber-300'
                }`}
              >
                {remainingSec}s
              </span>
            ) : null}
          </div>
        </div>

        {state.phase !== 'GAME_OVER' ? (
          <div className="w-full h-1.5 rounded-full bg-black/60 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                state.phase === 'NIGHT'
                  ? 'bg-indigo-400'
                  : state.phase === 'VOTING'
                  ? 'bg-rose-500'
                  : 'bg-amber-400'
              }`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        ) : null}

        {!amAlive && state.phase !== 'GAME_OVER' ? (
          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-amber-300/95 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-1.5">
            <Eye size={13} className="shrink-0" />
            <span className="truncate">{t(lang, 'watchingUntilOver')}</span>
          </div>
        ) : null}
      </div>

      {/* NIGHT PHASE */}
      {state.phase === 'NIGHT' ? (
        <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto">
          {!amAlive ? (
            <div className="flex-1 flex flex-col gap-3 min-h-0">
              {/* Live Night Watch Board for Eliminated / Spectating Players */}
              <div className="bg-[#121017]/90 border border-indigo-400/25 rounded-2xl p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Eye size={16} className="text-amber-300" />
                    <h3 className="font-display text-sm sm:text-base font-bold text-slate-100">
                      {t(lang, 'nightWatchTitle')}
                    </h3>
                  </div>
                  <span className="text-xs text-slate-400 font-mono-num">
                    {t(lang, 'aliveCount', { alive: alivePlayers.length, total: state.players.length })}
                  </span>
                </div>

                {state.spectatorNightActions ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {alivePlayers
                      .filter((p) => p.revealedRole && hasNightAction(p.revealedRole))
                      .map((actor) => {
                        const role = actor.revealedRole!;
                        const pal = ROLE_COLORS[role];
                        const acts = state.spectatorNightActions!;
                        let targetId: string | null = null;
                        if (isMafiaTeam(role)) targetId = acts.mafiaVotes[actor.id] || null;
                        else if (role === 'doctor') targetId = acts.doctorTarget;
                        else if (role === 'sheriff') targetId = acts.sheriffTarget;
                        else if (role === 'maniac') targetId = acts.maniacTarget;
                        else if (role === 'blocker') targetId = acts.blockerTarget;

                        const targetName = targetId
                          ? state.players.find((pl) => pl.id === targetId)?.name
                          : null;

                        return (
                          <div
                            key={actor.id}
                            className={`p-2.5 rounded-xl border ${pal.bg} ${pal.border} flex items-center justify-between gap-2`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <PlayerAvatar avatarId={actor.avatarId} isBot={actor.isBot} size="xs" />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-100 truncate">
                                  {actor.name}
                                </div>
                                <div className={`text-[10px] font-bold flex items-center gap-1 ${pal.text}`}>
                                  <RoleEmblem role={role} size={11} />
                                  <span>{getRoleName(lang, role)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              {targetName ? (
                                <span className="px-2 py-1 rounded-lg bg-black/45 border border-amber-400/30 text-xs font-bold text-amber-300">
                                  → {targetName}
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400 italic">
                                  {t(lang, 'nightChoosing')}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {alivePlayers.map((p) => (
                      <div
                        key={p.id}
                        className="p-2 rounded-xl bg-black/35 border border-white/[0.07] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="xs" />
                          <span className="text-xs font-semibold text-slate-100 truncate">{p.name}</span>
                        </div>
                        {p.hasActedNight ? (
                          <Check size={13} className="text-emerald-400 shrink-0" />
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* All Players Role Roster + Chat Recap */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 min-h-0">
                <div className="lg:col-span-6 bg-[#121017]/80 border border-white/[0.08] rounded-2xl p-3 overflow-y-auto">
                  <div className="grid grid-cols-2 gap-2">
                    {state.players.map((p) => {
                      const pal = p.revealedRole ? ROLE_COLORS[p.revealedRole] : null;
                      return (
                        <div
                          key={p.id}
                          className={`p-2 rounded-xl border flex items-center gap-2 ${
                            p.alive
                              ? 'bg-black/35 border-white/[0.07]'
                              : 'bg-black/20 border-white/[0.03] opacity-55'
                          }`}
                        >
                          <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="xs" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-100 truncate">{p.name}</div>
                            <div className={`text-[10px] truncate ${pal ? pal.text : 'text-slate-400'}`}>
                              {p.revealedRole
                                ? `${getRoleName(lang, p.revealedRole)}${!p.alive ? ` · ${t(lang, 'deadLabel')}` : ''}`
                                : p.alive
                                ? t(lang, 'aliveLabel')
                                : t(lang, 'deadLabel')}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {state.chat.length > 0 ? (
                  <div className="lg:col-span-6 bg-[#121017]/80 border border-white/[0.08] rounded-2xl p-3 flex flex-col min-h-[140px]">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 mb-2">
                      <MessageSquare size={13} />
                      <span>{t(lang, 'phaseDay')}</span>
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                      {state.chat.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded-lg px-2.5 py-1.5 text-xs ${
                            msg.isSystem
                              ? 'bg-amber-500/15 border border-amber-500/30 text-amber-200'
                              : 'bg-black/40 border border-white/[0.06] text-slate-200'
                          }`}
                        >
                          {msg.isSystem && msg.systemKey ? (
                            <span>{t(lang, msg.systemKey as TranslationKey, msg.systemParams)}</span>
                          ) : (
                            <>
                              <span className="font-bold text-amber-300 mr-1">{msg.senderName}:</span>
                              <span>{msg.text}</span>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : !hasNightAction(state.myRole) ? (
            <div className="flex-1 rounded-2xl bg-black/40 border border-white/[0.08] p-6 flex flex-col items-center justify-center text-center">
              <Moon size={36} className="text-indigo-300 mb-3" />
              <p className="text-sm text-slate-300 max-w-md">{t(lang, 'nightSleepCitizen')}</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-3">
              {/* Mafia Coordination Strip */}
              {isMafiaTeam(state.myRole) && state.mafiaTeammates.length > 1 ? (
                <div className="rounded-xl bg-rose-950/35 border border-rose-500/30 p-3">
                  <div className="text-xs font-bold text-rose-300 mb-2">
                    {t(lang, 'nightMafiaTeam')}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {state.mafiaTeammates.map((tid) => {
                      const mate = state.players.find((p) => p.id === tid);
                      const voteTargetId = state.mafiaVotes[tid];
                      const voteTargetName = state.players.find((p) => p.id === voteTargetId)?.name;
                      if (!mate) return null;
                      return (
                        <div
                          key={tid}
                          className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-rose-500/20 text-xs text-slate-200 flex items-center gap-1.5"
                        >
                          <span className="font-semibold">{mate.name}</span>
                          {mate.revealedRole === 'don' ? (
                            <span className="text-amber-300 text-[10px]">(Don)</span>
                          ) : null}
                          {voteTargetName ? (
                            <span className="text-rose-300">→ {voteTargetName}</span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Sheriff Dossier */}
              {state.myRole === 'sheriff' && state.sheriffResults.length > 0 ? (
                <div className="rounded-xl bg-sky-950/35 border border-sky-500/30 p-3">
                  <div className="text-xs font-bold text-sky-300 mb-2">
                    {t(lang, 'nightSheriffHistory')}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {state.sheriffResults.map((res, idx) => (
                      <div
                        key={idx}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-medium ${
                          res.isGuilty
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                            : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        }`}
                      >
                        N{res.nightNumber}: {res.targetName} ·{' '}
                        <span className="font-bold">
                          {res.isGuilty ? t(lang, 'nightGuilty') : t(lang, 'nightClean')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Night Target Picker Grid */}
              <div className="bg-[#121017]/80 border border-white/[0.08] rounded-2xl p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-100">
                    {t(lang, 'nightPickTarget')}
                  </h3>
                  {state.myRole === 'doctor' && state.lastDoctorHealId ? (
                    <span className="text-xs text-amber-300">{t(lang, 'nightCantHealTwice')}</span>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {alivePlayers.map((p) => {
                    const isSelf = p.id === myPlayerId;
                    const isTeammateMafia =
                      isMafiaTeam(state.myRole) && state.mafiaTeammates.includes(p.id);
                    const disabled =
                      (state.myRole === 'doctor' && p.id === state.lastDoctorHealId) ||
                      (state.myRole !== 'doctor' && isSelf) ||
                      isTeammateMafia;
                    const selected = state.myNightTarget === p.id;

                    return (
                      <button
                        key={p.id}
                        disabled={disabled}
                        onClick={() => {
                          soundFX.playClick();
                          onNightTarget(p.id);
                        }}
                        className={`min-h-[56px] p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                          selected
                            ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400'
                            : disabled
                            ? 'bg-black/25 border-white/[0.04] opacity-40 cursor-not-allowed'
                            : 'bg-black/40 hover:bg-white/[0.06] border-white/[0.08] cursor-pointer'
                        }`}
                      >
                        <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                            {isSelf ? `${p.name} (${t(lang, 'youLabel')})` : p.name}
                          </div>
                          {selected ? (
                            <div className="text-[11px] font-bold text-amber-300">✓</div>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* DAY DISCUSSION PHASE */}
      {state.phase === 'DAY_DISCUSSION' ? (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 landscape-mafia-day gap-2.5 sm:gap-3 min-h-0">
          {/* Left Column: Morning Report & Alive Roster */}
          <div className="lg:col-span-5 landscape-mafia-day-left flex flex-col gap-2.5 sm:gap-3 min-h-0">
            <div className="bg-[#121017]/90 border border-amber-500/25 rounded-2xl p-3 sm:p-3.5 shrink-0">
              <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
                <h3 className="font-display text-xs sm:text-sm font-bold text-amber-300">
                  {t(lang, 'morningReportTitle')}
                </h3>
                {amAlive ? (
                  <button
                    onClick={() => {
                      soundFX.playClick();
                      onSkipDay();
                    }}
                    disabled={state.skipDayVoterIds.includes(myPlayerId)}
                    className="h-8 px-2.5 sm:px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] disabled:opacity-50 text-[11px] sm:text-xs font-semibold text-slate-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <FastForward size={13} />
                    {t(lang, 'skipToVote')} ({state.skipDayVoterIds.length})
                  </button>
                ) : null}
              </div>

              <div className="space-y-1 max-h-20 overflow-y-auto">
                {state.morningReport.map((entry, idx) => (
                  <p key={idx} className="text-xs sm:text-sm text-slate-200 leading-snug">
                    {t(lang, entry.key as TranslationKey, entry.params)}
                  </p>
                ))}
              </div>
            </div>

            {/* Compact Alive/Dead Grid */}
            <div className="bg-[#121017]/80 border border-white/[0.08] rounded-2xl p-2.5 sm:p-3 overflow-y-auto max-h-28 sm:max-h-44 lg:max-h-none lg:flex-1">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5 sm:gap-2">
                {state.players.map((p) => (
                  <div
                    key={p.id}
                    className={`p-1.5 sm:p-2 rounded-xl border flex items-center gap-2 ${
                      p.alive
                        ? 'bg-black/35 border-white/[0.07]'
                        : 'bg-black/20 border-white/[0.03] opacity-45'
                    }`}
                  >
                    <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="xs" />
                    <div className="min-w-0">
                      <div className="text-[11px] sm:text-xs font-semibold text-slate-100 truncate">{p.name}</div>
                      <div className={`text-[10px] truncate ${!amAlive && p.revealedRole ? ROLE_COLORS[p.revealedRole].text : 'text-slate-400'}`}>
                        {!amAlive && p.revealedRole
                          ? `${getRoleName(lang, p.revealedRole)}${!p.alive ? ` · ${t(lang, 'deadLabel')}` : ''}`
                          : p.alive
                          ? t(lang, 'aliveLabel')
                          : p.revealedRole
                          ? getRoleName(lang, p.revealedRole)
                          : t(lang, 'deadLabel')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Live Room Chat + Quick Accusation Buttons */}
          <div className="lg:col-span-7 landscape-mafia-day-right bg-[#121017]/90 border border-white/[0.08] rounded-2xl p-3 sm:p-3.5 flex flex-col min-h-[190px] flex-1">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300 mb-2">
              <MessageSquare size={14} className="text-amber-400" />
              <span>{t(lang, 'phaseDay')}</span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 mb-3">
              {state.chat.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl px-3 py-2 text-xs sm:text-sm ${
                    msg.isSystem
                      ? 'bg-amber-500/15 border border-amber-500/30 text-amber-200 font-medium'
                      : msg.senderId === myPlayerId
                      ? 'bg-emerald-500/15 border border-emerald-500/25 text-slate-100'
                      : 'bg-black/40 border border-white/[0.06] text-slate-200'
                  }`}
                >
                  {msg.isSystem && msg.systemKey ? (
                    <span>{t(lang, msg.systemKey as TranslationKey, msg.systemParams)}</span>
                  ) : (
                    <>
                      <span className="font-bold text-amber-300 mr-1.5">{msg.senderName}:</span>
                      <span>{msg.text}</span>
                    </>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Accusation Bar + Chat Input */}
            {amAlive ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={accuseTargetId}
                    onChange={(e) => setAccuseTargetId(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-black/50 border border-white/10 text-xs text-slate-200"
                  >
                    {alivePlayers
                      .filter((p) => p.id !== myPlayerId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => onQuickAccusation('suspect', accuseTargetId)}
                    className="h-9 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <ShieldAlert size={13} />
                    {t(lang, 'quickAccuse', {
                      name: state.players.find((p) => p.id === accuseTargetId)?.name || '',
                    })}
                  </button>

                  <button
                    type="button"
                    onClick={() => onQuickAccusation('innocent')}
                    className="h-9 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-emerald-200 text-xs font-semibold cursor-pointer"
                  >
                    {t(lang, 'quickInnocent')}
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatText.trim()) return;
                    onSendChat(chatText);
                    setChatText('');
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder={t(lang, 'chatPlaceholder')}
                    className="flex-1 h-11 px-3.5 rounded-xl bg-black/50 border border-white/10 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    className="h-11 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send size={14} />
                    <span className="hidden sm:inline">{t(lang, 'send')}</span>
                  </button>
                </form>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* VOTING PHASE */}
      {state.phase === 'VOTING' ? (
        <div className="flex-1 bg-[#121017]/90 border border-white/[0.08] rounded-2xl p-4 flex flex-col min-h-0 overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 mb-4">
            {alivePlayers.map((p) => {
              const count = voteCounts[p.id] || 0;
              const isSelected = state.myVote === p.id;
              const voters = !amAlive
                ? Object.entries(state.votes)
                    .filter(([, target]) => target === p.id)
                    .map(([voterId]) => state.players.find((pl) => pl.id === voterId)?.name)
                    .filter(Boolean)
                : [];
              return (
                <button
                  key={p.id}
                  disabled={!amAlive}
                  onClick={() => {
                    soundFX.playClick();
                    onVote(p.id);
                  }}
                  className={`min-h-[68px] p-3 rounded-xl border text-left flex flex-col justify-between transition-all ${
                    isSelected
                      ? 'bg-rose-500/20 border-rose-400 ring-1 ring-rose-400'
                      : amAlive
                      ? 'bg-black/40 hover:bg-white/[0.06] border-white/[0.08] cursor-pointer'
                      : 'bg-black/25 border-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="sm" />
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-semibold text-slate-100 truncate block">
                        {p.name}
                      </span>
                      {!amAlive && p.revealedRole ? (
                        <span className={`text-[10px] font-bold ${ROLE_COLORS[p.revealedRole].text}`}>
                          {getRoleName(lang, p.revealedRole)}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-2">
                    <span className="font-mono-num text-xs font-bold text-amber-300">
                      {t(lang, 'votesLabel', { count })}
                    </span>
                    {isSelected ? <Check size={14} className="text-rose-300" /> : null}
                  </div>

                  {voters.length > 0 ? (
                    <div className="text-[10px] text-slate-400 mt-1 truncate">
                      {voters.join(', ')}
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>

          {amAlive ? (
            <button
              onClick={() => {
                soundFX.playClick();
                onVote('SKIP');
              }}
              className={`mt-auto h-12 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer ${
                state.myVote === 'SKIP'
                  ? 'bg-slate-700 border-slate-400 text-white'
                  : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-slate-200'
              }`}
            >
              {t(lang, 'voteSkip')} · {t(lang, 'votesLabel', { count: voteCounts['SKIP'] || 0 })}
            </button>
          ) : (
            <div className="mt-auto h-11 rounded-xl border border-white/[0.08] bg-black/30 flex items-center justify-center text-xs text-slate-300">
              {t(lang, 'voteSkip')} · {t(lang, 'votesLabel', { count: voteCounts['SKIP'] || 0 })}
            </div>
          )}
        </div>
      ) : null}

      {/* GAME OVER PHASE: FULL ROLE SUMMARY */}
      {state.phase === 'GAME_OVER' ? (
        <div className="flex-1 bg-[#121017]/95 border border-amber-400/30 rounded-2xl p-4 sm:p-6 flex flex-col min-h-0 overflow-y-auto">
          <div className="text-center mb-5">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center mx-auto mb-3">
              <Trophy size={28} className="text-amber-300" />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {isMafiaWin
                ? t(lang, 'winMafia')
                : isManiacWin
                ? t(lang, 'winManiac')
                : t(lang, 'winCitizens')}
            </h2>
          </div>

          <h3 className="font-display text-sm font-bold text-slate-300 mb-2.5">
            {t(lang, 'roleSummaryTitle')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-5 overflow-y-auto">
            {state.players.map((p) => {
              const role = p.revealedRole || 'citizen';
              const pal = ROLE_COLORS[role];
              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border ${pal.bg} ${pal.border} flex items-center justify-between gap-2`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar avatarId={p.avatarId} isBot={p.isBot} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-100 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.alive ? t(lang, 'aliveLabel') : t(lang, 'deadLabel')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <RoleEmblem role={role} size={16} />
                    <span className={`text-xs font-bold ${pal.text}`}>{getRoleName(lang, role)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {isHost ? (
            <div className="mt-auto grid grid-cols-2 gap-3 max-w-md mx-auto w-full">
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
            <p className="text-center text-xs text-slate-400 mt-auto">{t(lang, 'waitingForHost')}</p>
          )}
        </div>
      ) : null}
    </div>
  );
};
