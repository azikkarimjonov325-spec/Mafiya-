import {
  Language,
  MafiaChatMessage,
  MafiaClientState,
  MafiaFaction,
  MafiaHostState,
  MafiaPublicPlayer,
  MafiaReportEntry,
  MafiaRole,
  MafiaTimerOption,
  RoomPlayer,
} from '../types/game';
import { getRoleName } from '../i18n/translations';

export const MAFIA_REVEAL_MS = 10000;

export function buildBalancedRoles(count: number): MafiaRole[] {
  const roles: MafiaRole[] = [];

  if (count <= 5) {
    // 4-5 players: 1 Mafia, 1 Sheriff, rest Citizens
    roles.push('mafia', 'sheriff');
  } else if (count <= 8) {
    // 6-8 players: 2 Mafia, 1 Sheriff, 1 Doctor, rest Citizens
    roles.push('mafia', 'mafia', 'sheriff', 'doctor');
  } else if (count <= 12) {
    // 9-12 players: 1 Don, 2 Mafia, 1 Sheriff, 1 Doctor, 1 Maniac, rest Citizens
    roles.push('don', 'mafia', 'mafia', 'sheriff', 'doctor', 'maniac');
  } else {
    // 13-20 players: 1 Don, 3-4 Mafia, 1 Sheriff, 1 Doctor, 1 Maniac, 1 Role-Blocker, rest Citizens
    const mafiaCount = count >= 17 ? 4 : 3;
    roles.push('don');
    for (let i = 0; i < mafiaCount; i++) roles.push('mafia');
    roles.push('sheriff', 'doctor', 'maniac', 'blocker');
  }

  while (roles.length < count) {
    roles.push('citizen');
  }

  // Fisher-Yates shuffle
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  return roles;
}

export function isMafiaTeam(role: MafiaRole): boolean {
  return role === 'mafia' || role === 'don';
}

export function hasNightAction(role: MafiaRole): boolean {
  return role !== 'citizen';
}

export function createMafiaGame(
  roomPlayers: RoomPlayer[],
  timerSec: MafiaTimerOption = 60,
  now = Date.now()
): MafiaHostState {
  const roles = buildBalancedRoles(roomPlayers.length);

  return {
    phase: 'ROLE_REVEAL',
    round: 1,
    phaseDeadline: now + MAFIA_REVEAL_MS,
    phaseDurationMs: timerSec * 1000,
    players: roomPlayers.map((p, idx) => ({
      id: p.id,
      name: p.name,
      avatarId: p.avatarId,
      isBot: p.isBot,
      alive: true,
      connected: p.connected,
      role: roles[idx],
    })),
    nightActions: {
      mafiaVotes: {},
      doctorTarget: null,
      sheriffTarget: null,
      maniacTarget: null,
      blockerTarget: null,
      donCheckTarget: null,
    },
    lastDoctorHealId: null,
    sheriffHistory: [],
    votes: {},
    morningReport: [],
    chat: [],
    winnerFaction: null,
    roleRevealAckIds: roomPlayers.filter((p) => p.isBot).map((p) => p.id),
    skipDayVoterIds: [],
  };
}

export function acknowledgeRoleReveal(state: MafiaHostState, playerId: string, now = Date.now()): boolean {
  if (state.phase !== 'ROLE_REVEAL') return false;
  if (!state.roleRevealAckIds.includes(playerId)) {
    state.roleRevealAckIds.push(playerId);
  }
  const allHumansAcked = state.players
    .filter((p) => !p.isBot)
    .every((p) => state.roleRevealAckIds.includes(p.id));

  if (allHumansAcked) {
    startNightPhase(state, now);
  }
  return true;
}

export function startNightPhase(state: MafiaHostState, now = Date.now()) {
  state.phase = 'NIGHT';
  state.phaseDeadline = now + state.phaseDurationMs;
  state.nightActions = {
    mafiaVotes: {},
    doctorTarget: null,
    sheriffTarget: null,
    maniacTarget: null,
    blockerTarget: null,
    donCheckTarget: null,
  };
  state.votes = {};
  state.skipDayVoterIds = [];
}

export function submitNightAction(state: MafiaHostState, playerId: string, targetId: string): boolean {
  if (state.phase !== 'NIGHT') return false;
  const actor = state.players.find((p) => p.id === playerId && p.alive);
  const target = state.players.find((p) => p.id === targetId && p.alive);
  if (!actor || !target) return false;

  switch (actor.role) {
    case 'mafia':
    case 'don':
      if (isMafiaTeam(target.role)) return false;
      state.nightActions.mafiaVotes[playerId] = targetId;
      return true;
    case 'doctor':
      if (targetId === state.lastDoctorHealId) return false;
      state.nightActions.doctorTarget = targetId;
      return true;
    case 'sheriff':
      if (targetId === playerId) return false;
      state.nightActions.sheriffTarget = targetId;
      return true;
    case 'maniac':
      if (targetId === playerId) return false;
      state.nightActions.maniacTarget = targetId;
      return true;
    case 'blocker':
      if (targetId === playerId) return false;
      state.nightActions.blockerTarget = targetId;
      return true;
    default:
      return false;
  }
}

export function areAllNightActionsSubmitted(state: MafiaHostState): boolean {
  const aliveActive = state.players.filter((p) => p.alive && hasNightAction(p.role));
  for (const p of aliveActive) {
    if (isMafiaTeam(p.role)) {
      if (!state.nightActions.mafiaVotes[p.id]) return false;
    } else if (p.role === 'doctor') {
      if (!state.nightActions.doctorTarget) return false;
    } else if (p.role === 'sheriff') {
      if (!state.nightActions.sheriffTarget) return false;
    } else if (p.role === 'maniac') {
      if (!state.nightActions.maniacTarget) return false;
    } else if (p.role === 'blocker') {
      if (!state.nightActions.blockerTarget) return false;
    }
  }
  return true;
}

function resolveMode(votes: string[]): string | null {
  if (votes.length === 0) return null;
  const counts: Record<string, number> = {};
  for (const v of votes) counts[v] = (counts[v] || 0) + 1;
  let best: string | null = null;
  let bestCount = 0;
  for (const [k, c] of Object.entries(counts)) {
    if (c > bestCount) {
      best = k;
      bestCount = c;
    }
  }
  return best;
}

export function checkMafiaWinner(state: MafiaHostState): MafiaFaction | null {
  const alive = state.players.filter((p) => p.alive);
  const aliveMafia = alive.filter((p) => isMafiaTeam(p.role)).length;
  const aliveManiac = alive.filter((p) => p.role === 'maniac').length;
  const aliveTown = alive.length - aliveMafia - aliveManiac;

  // Maniac wins if <= 2 alive and Maniac is alive
  if (aliveManiac > 0 && alive.length <= 2) {
    return 'maniac';
  }
  // Citizens win if no Mafia and no Maniac remain
  if (aliveMafia === 0 && aliveManiac === 0) {
    return 'citizens';
  }
  // Mafia wins if Mafia >= non-Mafia and no Maniac left (or Mafia outnumbers everyone)
  if (aliveMafia > 0 && aliveManiac === 0 && aliveMafia >= aliveTown) {
    return 'mafia';
  }
  return null;
}

export function resolveNightPhase(state: MafiaHostState, lang: Language, now = Date.now()): void {
  if (state.phase !== 'NIGHT') return;

  const report: MafiaReportEntry[] = [];
  const blockedId = state.nightActions.blockerTarget;
  if (blockedId) {
    report.push({ key: 'modBlockedNotice' });
  }

  // Doctor heal (unless blocked)
  const doctor = state.players.find((p) => p.alive && p.role === 'doctor');
  const doctorBlocked = doctor && blockedId === doctor.id;
  const healedId = !doctorBlocked ? state.nightActions.doctorTarget : null;
  if (healedId) {
    state.lastDoctorHealId = healedId;
  } else {
    state.lastDoctorHealId = null;
  }

  // Sheriff check (unless blocked)
  const sheriff = state.players.find((p) => p.alive && p.role === 'sheriff');
  const sheriffBlocked = sheriff && blockedId === sheriff.id;
  if (sheriff && !sheriffBlocked && state.nightActions.sheriffTarget) {
    const inspected = state.players.find((p) => p.id === state.nightActions.sheriffTarget);
    if (inspected) {
      // Classic rule: Mafia shows guilty, Don disguises as clean
      const isGuilty = inspected.role === 'mafia';
      state.sheriffHistory.push({
        targetId: inspected.id,
        targetName: inspected.name,
        isGuilty,
        nightNumber: state.round,
      });
    }
  }

  // Mafia kill (filter out blocked mafia voters; Don vote has 2x weight if not blocked)
  const validMafiaVotes: string[] = [];
  for (const [voterId, targetId] of Object.entries(state.nightActions.mafiaVotes)) {
    if (voterId === blockedId) continue;
    const voter = state.players.find((p) => p.id === voterId && p.alive);
    if (!voter) continue;
    validMafiaVotes.push(targetId);
    if (voter.role === 'don') validMafiaVotes.push(targetId);
  }
  const mafiaTargetId = resolveMode(validMafiaVotes);

  // Maniac kill (unless blocked)
  const maniac = state.players.find((p) => p.alive && p.role === 'maniac');
  const maniacBlocked = maniac && blockedId === maniac.id;
  const maniacTargetId = !maniacBlocked ? state.nightActions.maniacTarget : null;

  const killTargets = new Set<string>();
  if (mafiaTargetId) killTargets.add(mafiaTargetId);
  if (maniacTargetId) killTargets.add(maniacTargetId);

  let savedSomeone = false;
  let killedCount = 0;

  for (const targetId of killTargets) {
    if (targetId === healedId) {
      savedSomeone = true;
      continue;
    }
    const victim = state.players.find((p) => p.id === targetId && p.alive);
    if (victim) {
      victim.alive = false;
      killedCount++;
      report.push({
        key: 'modKilledNight',
        params: { name: victim.name, role: getRoleName(lang, victim.role) },
      });
    }
  }

  if (savedSomeone) {
    report.push({ key: 'modSavedNight' });
  }
  if (killedCount === 0) {
    report.push({ key: 'modQuietNight' });
  }

  state.morningReport = report;

  const winner = checkMafiaWinner(state);
  if (winner) {
    state.phase = 'GAME_OVER';
    state.winnerFaction = winner;
    return;
  }

  state.phase = 'DAY_DISCUSSION';
  state.phaseDeadline = now + state.phaseDurationMs;
  state.skipDayVoterIds = [];
}

export function addMafiaChat(
  state: MafiaHostState,
  playerId: string,
  text: string,
  now = Date.now()
): boolean {
  if (state.phase !== 'DAY_DISCUSSION' && state.phase !== 'VOTING') return false;
  const sender = state.players.find((p) => p.id === playerId && p.alive);
  if (!sender) return false;
  const clean = text.trim().slice(0, 180);
  if (!clean) return false;

  const msg: MafiaChatMessage = {
    id: `msg_${now}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: sender.id,
    senderName: sender.name,
    senderAvatar: sender.avatarId,
    text: clean,
    timestamp: now,
  };
  state.chat = [...state.chat.slice(-49), msg];
  return true;
}

export function voteSkipDay(state: MafiaHostState, playerId: string, now = Date.now()): boolean {
  if (state.phase !== 'DAY_DISCUSSION') return false;
  const voter = state.players.find((p) => p.id === playerId && p.alive);
  if (!voter) return false;

  if (!state.skipDayVoterIds.includes(playerId)) {
    state.skipDayVoterIds.push(playerId);
  }
  const aliveHumans = state.players.filter((p) => p.alive && !p.isBot).length;
  const aliveTotal = state.players.filter((p) => p.alive).length;
  const needed = aliveHumans > 0 ? Math.ceil(aliveHumans * 0.6) : Math.ceil(aliveTotal * 0.5);

  if (state.skipDayVoterIds.length >= needed) {
    startVotingPhase(state, now);
  }
  return true;
}

export function startVotingPhase(state: MafiaHostState, now = Date.now()): void {
  state.phase = 'VOTING';
  state.phaseDeadline = now + state.phaseDurationMs;
  state.votes = {};
}

export function submitMafiaVote(state: MafiaHostState, playerId: string, targetId: string): boolean {
  if (state.phase !== 'VOTING') return false;
  const voter = state.players.find((p) => p.id === playerId && p.alive);
  if (!voter) return false;

  if (targetId !== 'SKIP') {
    const target = state.players.find((p) => p.id === targetId && p.alive);
    if (!target) return false;
  }

  state.votes[playerId] = targetId;
  return true;
}

export function areAllVotesCast(state: MafiaHostState): boolean {
  const alive = state.players.filter((p) => p.alive);
  return alive.every((p) => Boolean(state.votes[p.id]));
}

export function resolveVotingPhase(state: MafiaHostState, lang: Language, now = Date.now()): void {
  if (state.phase !== 'VOTING') return;

  const counts: Record<string, number> = {};
  for (const targetId of Object.values(state.votes)) {
    counts[targetId] = (counts[targetId] || 0) + 1;
  }

  let topTarget: string | null = null;
  let topCount = 0;
  let isTie = false;

  for (const [targetId, c] of Object.entries(counts)) {
    if (c > topCount) {
      topTarget = targetId;
      topCount = c;
      isTie = false;
    } else if (c === topCount) {
      isTie = true;
    }
  }

  const sysMsg: MafiaChatMessage = {
    id: `sys_${now}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: 'MODERATOR',
    senderName: 'Moderator',
    senderAvatar: 'crown',
    text: '',
    isSystem: true,
    timestamp: now,
  };

  if (!isTie && topTarget && topTarget !== 'SKIP') {
    const victim = state.players.find((p) => p.id === topTarget && p.alive);
    if (victim) {
      victim.alive = false;
      sysMsg.systemKey = 'modVotedOut';
      sysMsg.systemParams = { name: victim.name, role: getRoleName(lang, victim.role) };
    }
  } else {
    sysMsg.systemKey = 'modVoteTie';
  }

  state.chat = [...state.chat.slice(-49), sysMsg];

  const winner = checkMafiaWinner(state);
  if (winner) {
    state.phase = 'GAME_OVER';
    state.winnerFaction = winner;
    return;
  }

  state.round += 1;
  startNightPhase(state, now);
}

/* ==================== SMART BOTS ==================== */
export function runMafiaBotNightActions(state: MafiaHostState): boolean {
  if (state.phase !== 'NIGHT') return false;
  let changed = false;
  const alive = state.players.filter((p) => p.alive);

  for (const bot of alive) {
    if (!bot.isBot || !hasNightAction(bot.role)) continue;

    if (isMafiaTeam(bot.role) && !state.nightActions.mafiaVotes[bot.id]) {
      const nonMafia = alive.filter((p) => !isMafiaTeam(p.role));
      if (nonMafia.length > 0) {
        // Coordinate if another mafia already voted
        const existingVote = Object.values(state.nightActions.mafiaVotes)[0];
        const target =
          existingVote && nonMafia.some((p) => p.id === existingVote)
            ? existingVote
            : nonMafia[Math.floor(Math.random() * nonMafia.length)].id;
        state.nightActions.mafiaVotes[bot.id] = target;
        changed = true;
      }
    } else if (bot.role === 'doctor' && !state.nightActions.doctorTarget) {
      const candidates = alive.filter((p) => p.id !== state.lastDoctorHealId);
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        state.nightActions.doctorTarget = pick.id;
        changed = true;
      }
    } else if (bot.role === 'sheriff' && !state.nightActions.sheriffTarget) {
      const checkedIds = new Set(state.sheriffHistory.map((h) => h.targetId));
      const unchecked = alive.filter((p) => p.id !== bot.id && !checkedIds.has(p.id));
      const pool = unchecked.length > 0 ? unchecked : alive.filter((p) => p.id !== bot.id);
      if (pool.length > 0) {
        state.nightActions.sheriffTarget = pool[Math.floor(Math.random() * pool.length)].id;
        changed = true;
      }
    } else if (bot.role === 'maniac' && !state.nightActions.maniacTarget) {
      const others = alive.filter((p) => p.id !== bot.id);
      if (others.length > 0) {
        state.nightActions.maniacTarget = others[Math.floor(Math.random() * others.length)].id;
        changed = true;
      }
    } else if (bot.role === 'blocker' && !state.nightActions.blockerTarget) {
      const others = alive.filter((p) => p.id !== bot.id);
      if (others.length > 0) {
        state.nightActions.blockerTarget = others[Math.floor(Math.random() * others.length)].id;
        changed = true;
      }
    }
  }
  return changed;
}

export function runMafiaBotDayChatter(state: MafiaHostState, lang: Language, now = Date.now()): boolean {
  if (state.phase !== 'DAY_DISCUSSION') return false;
  const aliveBots = state.players.filter((p) => p.alive && p.isBot);
  if (aliveBots.length === 0) return false;

  const bot = aliveBots[Math.floor(Math.random() * aliveBots.length)];
  const aliveOthers = state.players.filter((p) => p.alive && p.id !== bot.id);
  if (aliveOthers.length === 0) return false;

  // If bot is Sheriff and found a guilty player alive, accuse them!
  const guiltyFound =
    bot.role === 'sheriff'
      ? state.sheriffHistory.find((h) => h.isGuilty && state.players.some((p) => p.id === h.targetId && p.alive))
      : null;

  let text = '';
  if (guiltyFound) {
    const line = {
      uz: `Men Sherifman! ${guiltyFound.targetName} aniq Mafiya!`,
      ru: `Я Шериф! ${guiltyFound.targetName} точно Мафия!`,
      en: `I'm the Sheriff! ${guiltyFound.targetName} is Mafia!`,
    }[lang];
    text = line;
  } else {
    const suspectPool = isMafiaTeam(bot.role)
      ? aliveOthers.filter((p) => !isMafiaTeam(p.role))
      : aliveOthers;
    const target = (suspectPool.length > 0 ? suspectPool : aliveOthers)[
      Math.floor(Math.random() * (suspectPool.length > 0 ? suspectPool.length : aliveOthers.length))
    ];
    const templates = {
      uz: [
        `${target.name} juda shubhali ko‘rinmoqda...`,
        `Men tinch aholiman, menga ishoning!`,
        `Keling, ${target.name} ni tekshirib ko‘ramiz.`,
      ],
      ru: [
        `${target.name} ведёт себя подозрительно...`,
        `Я мирный житель, не голосуйте против меня!`,
        `Давайте проверим ${target.name} на голосовании.`,
      ],
      en: [
        `${target.name} seems really suspicious right now...`,
        `Trust me, I'm on the town's side!`,
        `Let's put pressure on ${target.name}.`,
      ],
    }[lang];
    text = templates[Math.floor(Math.random() * templates.length)];
  }

  return addMafiaChat(state, bot.id, text, now);
}

export function runMafiaBotVotes(state: MafiaHostState): boolean {
  if (state.phase !== 'VOTING') return false;
  let changed = false;
  const alive = state.players.filter((p) => p.alive);

  for (const bot of alive) {
    if (!bot.isBot || state.votes[bot.id]) continue;
    const others = alive.filter((p) => p.id !== bot.id);
    if (others.length === 0) {
      state.votes[bot.id] = 'SKIP';
      changed = true;
      continue;
    }

    let pool = others;
    if (isMafiaTeam(bot.role)) {
      const nonMafia = others.filter((p) => !isMafiaTeam(p.role));
      if (nonMafia.length > 0) pool = nonMafia;
    }

    const pick = pool[Math.floor(Math.random() * pool.length)];
    state.votes[bot.id] = Math.random() < 0.12 ? 'SKIP' : pick.id;
    changed = true;
  }
  return changed;
}

export function stepOutMafiaToSpectate(
  state: MafiaHostState,
  playerId: string,
  lang: Language,
  now = Date.now()
): boolean {
  if (state.phase === 'GAME_OVER') return false;
  const target = state.players.find((p) => p.id === playerId && p.alive);
  if (!target) return false;

  target.alive = false;

  if (state.phase === 'ROLE_REVEAL') {
    if (!state.roleRevealAckIds.includes(playerId)) {
      state.roleRevealAckIds.push(playerId);
    }
  } else {
    const sysMsg: MafiaChatMessage = {
      id: `sys_${now}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: 'MODERATOR',
      senderName: 'Moderator',
      senderAvatar: 'crown',
      text: '',
      isSystem: true,
      systemKey: 'modSteppedOut',
      systemParams: { name: target.name, role: getRoleName(lang, target.role) },
      timestamp: now,
    };
    state.chat = [...state.chat.slice(-49), sysMsg];
  }

  const winner = checkMafiaWinner(state);
  if (winner) {
    state.phase = 'GAME_OVER';
    state.winnerFaction = winner;
    return true;
  }

  if (state.phase === 'ROLE_REVEAL') {
    const allHumansAcked = state.players
      .filter((p) => !p.isBot && p.alive)
      .every((p) => state.roleRevealAckIds.includes(p.id));
    if (allHumansAcked) {
      startNightPhase(state, now);
    }
  }

  return true;
}

export function toMafiaClientState(state: MafiaHostState, viewerId: string): MafiaClientState {
  const viewer = state.players.find((p) => p.id === viewerId);
  const viewerRole: MafiaRole = viewer?.role || 'citizen';
  const viewerIsMafia = Boolean(viewer && isMafiaTeam(viewerRole));
  const isEliminatedViewer = Boolean(viewer && !viewer.alive);
  const isGameOver = state.phase === 'GAME_OVER';

  const mafiaTeammates = viewerIsMafia
    ? state.players.filter((p) => isMafiaTeam(p.role)).map((p) => p.id)
    : [];

  const publicPlayers: MafiaPublicPlayer[] = state.players.map((p) => {
    let revealedRole: MafiaRole | undefined;
    if (
      isGameOver ||
      isEliminatedViewer ||
      !p.alive ||
      p.id === viewerId ||
      (viewerIsMafia && isMafiaTeam(p.role))
    ) {
      revealedRole = p.role;
    }

    let hasActedNight = false;
    if (state.phase === 'NIGHT' && p.alive) {
      if (isMafiaTeam(p.role)) hasActedNight = Boolean(state.nightActions.mafiaVotes[p.id]);
      else if (p.role === 'doctor') hasActedNight = Boolean(state.nightActions.doctorTarget);
      else if (p.role === 'sheriff') hasActedNight = Boolean(state.nightActions.sheriffTarget);
      else if (p.role === 'maniac') hasActedNight = Boolean(state.nightActions.maniacTarget);
      else if (p.role === 'blocker') hasActedNight = Boolean(state.nightActions.blockerTarget);
    }

    return {
      id: p.id,
      name: p.name,
      avatarId: p.avatarId,
      isBot: p.isBot,
      alive: p.alive,
      connected: p.connected,
      revealedRole,
      hasActedNight,
    };
  });

  let myNightTarget: string | null = null;
  if (viewer && viewer.alive) {
    if (viewerRole === 'mafia' || viewerRole === 'don') {
      myNightTarget = state.nightActions.mafiaVotes[viewerId] || null;
    } else if (viewerRole === 'doctor') {
      myNightTarget = state.nightActions.doctorTarget;
    } else if (viewerRole === 'sheriff') {
      myNightTarget = state.nightActions.sheriffTarget;
    } else if (viewerRole === 'maniac') {
      myNightTarget = state.nightActions.maniacTarget;
    } else if (viewerRole === 'blocker') {
      myNightTarget = state.nightActions.blockerTarget;
    }
  }

  return {
    phase: state.phase,
    round: state.round,
    phaseDeadline: state.phaseDeadline,
    phaseDurationMs: state.phaseDurationMs,
    players: publicPlayers,
    myRole: viewerRole,
    mafiaTeammates,
    mafiaVotes: viewerIsMafia || isEliminatedViewer ? state.nightActions.mafiaVotes : {},
    myNightTarget,
    lastDoctorHealId: viewerRole === 'doctor' ? state.lastDoctorHealId : null,
    sheriffResults: viewerRole === 'sheriff' || isEliminatedViewer ? state.sheriffHistory : [],
    myVote: state.votes[viewerId] || null,
    votes: state.votes,
    morningReport: state.morningReport,
    chat: state.chat,
    winnerFaction: state.winnerFaction,
    roleRevealAckIds: state.roleRevealAckIds,
    skipDayVoterIds: state.skipDayVoterIds,
    spectatorNightActions: isEliminatedViewer
      ? {
          mafiaVotes: state.nightActions.mafiaVotes,
          doctorTarget: state.nightActions.doctorTarget,
          sheriffTarget: state.nightActions.sheriffTarget,
          maniacTarget: state.nightActions.maniacTarget,
          blockerTarget: state.nightActions.blockerTarget,
        }
      : undefined,
  };
}
