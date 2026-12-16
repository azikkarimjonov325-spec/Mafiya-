import {
  RoomPlayer,
  UnoCard,
  UnoClientState,
  UnoColor,
  UnoHostState,
  UnoValue,
} from '../types/game';

export const UNO_TURN_DURATION_MS = 15000;

const COLORS: UnoColor[] = ['red', 'blue', 'green', 'yellow'];
const VALUES_TWO_EACH: UnoValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];

export function getDeckScaling(playerCount: number): { decks: number; handSize: number } {
  if (playerCount <= 6) return { decks: 1, handSize: 7 };
  if (playerCount <= 12) return { decks: 2, handSize: 7 };
  return { decks: 3, handSize: 6 };
}

function buildSingleDeck(deckIndex: number): UnoCard[] {
  const cards: UnoCard[] = [];
  let seq = 0;

  for (const color of COLORS) {
    cards.push({ id: `d${deckIndex}_${seq++}`, color, value: '0' });
    for (const value of VALUES_TWO_EACH) {
      cards.push({ id: `d${deckIndex}_${seq++}`, color, value });
      cards.push({ id: `d${deckIndex}_${seq++}`, color, value });
    }
  }

  for (let i = 0; i < 4; i++) {
    cards.push({ id: `d${deckIndex}_${seq++}`, color: 'wild', value: 'wild' });
    cards.push({ id: `d${deckIndex}_${seq++}`, color: 'wild', value: 'wild4' });
  }

  return cards;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createUnoGame(roomPlayers: RoomPlayer[], now = Date.now()): UnoHostState {
  const { decks, handSize } = getDeckScaling(roomPlayers.length);
  let pool: UnoCard[] = [];
  for (let d = 0; d < decks; d++) {
    pool = pool.concat(buildSingleDeck(d));
  }
  pool = shuffle(pool);

  const hands: Record<string, UnoCard[]> = {};
  for (const p of roomPlayers) {
    hands[p.id] = pool.splice(0, handSize);
  }

  // Pick a non-wild4 starting card
  let firstIdx = pool.findIndex((c) => c.color !== 'wild' && !['draw2', 'skip', 'reverse'].includes(c.value));
  if (firstIdx === -1) firstIdx = 0;
  const [firstCard] = pool.splice(firstIdx, 1);

  const activeColor: UnoColor =
    firstCard.color === 'wild'
      ? COLORS[Math.floor(Math.random() * COLORS.length)]
      : firstCard.color;

  return {
    phase: 'PLAYING',
    players: roomPlayers.map((p) => ({
      id: p.id,
      name: p.name,
      avatarId: p.avatarId,
      isBot: p.isBot,
      cardCount: hands[p.id].length,
      saidUno: false,
      vulnerableToCatch: false,
      connected: p.connected,
    })),
    hands,
    drawPile: pool,
    discardPile: [firstCard],
    topCard: firstCard,
    activeColor,
    currentTurnIndex: 0,
    direction: 1,
    pendingDraw: 0,
    pendingDrawType: null,
    turnDeadline: now + UNO_TURN_DURATION_MS,
    deckCount: pool.length,
    deckDecksUsed: decks,
    winnerId: null,
    lastEvent: null,
  };
}

export function isCardPlayable(card: UnoCard, state: Pick<UnoHostState, 'topCard' | 'activeColor' | 'pendingDraw' | 'pendingDrawType'>): boolean {
  if (state.pendingDraw > 0 && state.pendingDrawType) {
    return card.value === state.pendingDrawType;
  }
  if (card.color === 'wild') return true;
  if (card.color === state.activeColor) return true;
  if (card.value === state.topCard.value) return true;
  return false;
}

function drawCardsFromPile(state: UnoHostState, count: number): UnoCard[] {
  const drawn: UnoCard[] = [];
  for (let i = 0; i < count; i++) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length <= 1) break;
      const top = state.discardPile[state.discardPile.length - 1];
      const recycled = shuffle(state.discardPile.slice(0, -1));
      state.drawPile = recycled;
      state.discardPile = [top];
    }
    const card = state.drawPile.pop();
    if (card) drawn.push(card);
  }
  state.deckCount = state.drawPile.length;
  return drawn;
}

function nextIndex(current: number, total: number, dir: 1 | -1, steps = 1): number {
  return (((current + dir * steps) % total) + total) % total;
}

function syncPlayerCounts(state: UnoHostState) {
  for (const p of state.players) {
    p.cardCount = state.hands[p.id]?.length ?? 0;
    if (p.cardCount > 1) {
      p.vulnerableToCatch = false;
      if (p.cardCount > 2) p.saidUno = false;
    }
  }
}

export function playUnoCard(
  state: UnoHostState,
  playerId: string,
  cardId: string,
  chosenColor?: UnoColor,
  now = Date.now()
): boolean {
  if (state.phase !== 'PLAYING') return false;
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) return false;

  const hand = state.hands[playerId];
  if (!hand) return false;

  const cardIndex = hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) return false;

  const card = hand[cardIndex];
  if (!isCardPlayable(card, state)) return false;

  // Remove card from hand & push to discard
  hand.splice(cardIndex, 1);
  state.discardPile.push(card);
  state.topCard = card;
  state.activeColor = card.color === 'wild' ? (chosenColor || 'red') : card.color;

  // Check UNO vulnerability when dropping to 1 card
  if (hand.length === 1) {
    if (!activePlayer.saidUno) {
      activePlayer.vulnerableToCatch = true;
    }
  } else {
    activePlayer.vulnerableToCatch = false;
    if (hand.length !== 2) activePlayer.saidUno = false;
  }

  syncPlayerCounts(state);

  // Check win condition immediately
  if (hand.length === 0) {
    state.phase = 'GAME_OVER';
    state.winnerId = playerId;
    state.lastEvent = {
      id: `ev_${now}`,
      key: 'unoLogPlayed',
      params: { name: activePlayer.name },
      timestamp: now,
    };
    return true;
  }

  let step = 1;
  let eventKey = 'unoLogPlayed';
  let eventParams: Record<string, string | number> = { name: activePlayer.name };

  if (card.value === 'reverse') {
    state.direction = state.direction === 1 ? -1 : 1;
    eventKey = 'unoLogReverse';
    eventParams = {};
  } else if (card.value === 'skip') {
    const skippedIdx = nextIndex(state.currentTurnIndex, state.players.length, state.direction, 1);
    const skippedPlayer = state.players[skippedIdx];
    step = 2;
    eventKey = 'unoLogSkip';
    eventParams = { name: skippedPlayer?.name || '' };
  } else if (card.value === 'draw2') {
    state.pendingDraw += 2;
    state.pendingDrawType = 'draw2';
  } else if (card.value === 'wild4') {
    state.pendingDraw += 4;
    state.pendingDrawType = 'wild4';
  }

  state.currentTurnIndex = nextIndex(state.currentTurnIndex, state.players.length, state.direction, step);
  state.turnDeadline = now + UNO_TURN_DURATION_MS;
  state.lastEvent = {
    id: `ev_${now}_${Math.random().toString(36).slice(2, 6)}`,
    key: eventKey,
    params: eventParams,
    timestamp: now,
  };

  return true;
}

export function drawUnoTurn(state: UnoHostState, playerId: string, isTimeout = false, now = Date.now()): boolean {
  if (state.phase !== 'PLAYING') return false;
  const activePlayer = state.players[state.currentTurnIndex];
  if (!activePlayer || activePlayer.id !== playerId) return false;

  const count = state.pendingDraw > 0 ? state.pendingDraw : 1;
  const drawn = drawCardsFromPile(state, count);
  state.hands[playerId].push(...drawn);
  state.pendingDraw = 0;
  state.pendingDrawType = null;
  activePlayer.saidUno = false;
  activePlayer.vulnerableToCatch = false;

  syncPlayerCounts(state);

  state.currentTurnIndex = nextIndex(state.currentTurnIndex, state.players.length, state.direction, 1);
  state.turnDeadline = now + UNO_TURN_DURATION_MS;
  state.lastEvent = {
    id: `ev_${now}_${Math.random().toString(36).slice(2, 6)}`,
    key: isTimeout ? 'unoLogTimeout' : 'unoLogDrew',
    params: { name: activePlayer.name, count: drawn.length },
    timestamp: now,
  };
  return true;
}

export function shoutUno(state: UnoHostState, playerId: string, now = Date.now()): boolean {
  if (state.phase !== 'PLAYING') return false;
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return false;
  const count = state.hands[playerId]?.length ?? 0;
  if (count <= 2 && !player.saidUno) {
    player.saidUno = true;
    player.vulnerableToCatch = false;
    state.lastEvent = {
      id: `ev_${now}_${Math.random().toString(36).slice(2, 6)}`,
      key: 'unoLogShout',
      params: { name: player.name },
      timestamp: now,
    };
    return true;
  }
  return false;
}

export function catchUno(state: UnoHostState, catcherId: string, targetId: string, now = Date.now()): boolean {
  if (state.phase !== 'PLAYING') return false;
  if (catcherId === targetId) return false;
  const catcher = state.players.find((p) => p.id === catcherId);
  const target = state.players.find((p) => p.id === targetId);
  if (!catcher || !target || !target.vulnerableToCatch) return false;

  const penalty = drawCardsFromPile(state, 2);
  state.hands[targetId].push(...penalty);
  target.vulnerableToCatch = false;
  target.saidUno = false;
  syncPlayerCounts(state);

  state.lastEvent = {
    id: `ev_${now}_${Math.random().toString(36).slice(2, 6)}`,
    key: 'unoLogCaught',
    params: { catcher: catcher.name, target: target.name },
    timestamp: now,
  };
  return true;
}

export function pickSmartBotMove(
  state: UnoHostState,
  botId: string
): { action: 'play'; cardId: string; color?: UnoColor } | { action: 'draw' } {
  const hand = state.hands[botId] || [];
  const playable = hand.filter((c) => isCardPlayable(c, state));
  if (playable.length === 0) return { action: 'draw' };

  // Prefer non-wild action/number cards first, save wilds for when needed
  const nonWild = playable.filter((c) => c.color !== 'wild');
  const chosen = nonWild.length > 0 ? nonWild[0] : playable[0];

  let bestColor: UnoColor = 'red';
  if (chosen.color === 'wild') {
    const counts: Record<UnoColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
    for (const c of hand) {
      if (c.color !== 'wild') counts[c.color]++;
    }
    bestColor = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] as UnoColor) || 'red';
  }

  return { action: 'play', cardId: chosen.id, color: bestColor };
}

export function leaveUnoToSpectate(state: UnoHostState, playerId: string, now = Date.now()): boolean {
  if (state.phase !== 'PLAYING') return false;
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return false;

  const leaving = state.players[idx];
  const hadTurn = idx === state.currentTurnIndex;

  // Return leaving player's cards back into the draw pile
  const returnedCards = state.hands[playerId] || [];
  if (returnedCards.length > 0) {
    state.drawPile = shuffle([...state.drawPile, ...returnedCards]);
  }
  delete state.hands[playerId];
  state.players.splice(idx, 1);
  state.deckCount = state.drawPile.length;

  // If only 1 player remains, they win immediately
  if (state.players.length <= 1) {
    state.phase = 'GAME_OVER';
    state.winnerId = state.players[0]?.id || null;
    state.currentTurnIndex = 0;
    state.lastEvent = {
      id: `ev_${now}_${Math.random().toString(36).slice(2, 6)}`,
      key: 'unoLogSteppedOut',
      params: { name: leaving.name },
      timestamp: now,
    };
    return true;
  }

  if (idx < state.currentTurnIndex) {
    state.currentTurnIndex -= 1;
  } else if (hadTurn) {
    state.pendingDraw = 0;
    state.pendingDrawType = null;
    if (state.direction === -1) {
      state.currentTurnIndex = (idx - 1 + state.players.length) % state.players.length;
    } else {
      state.currentTurnIndex = idx % state.players.length;
    }
    state.turnDeadline = now + UNO_TURN_DURATION_MS;
  } else if (state.currentTurnIndex >= state.players.length) {
    state.currentTurnIndex = 0;
  }

  state.lastEvent = {
    id: `ev_${now}_${Math.random().toString(36).slice(2, 6)}`,
    key: 'unoLogSteppedOut',
    params: { name: leaving.name },
    timestamp: now,
  };
  return true;
}

export function toUnoClientState(state: UnoHostState, viewerId: string): UnoClientState {
  return {
    phase: state.phase,
    players: state.players,
    myHand: state.hands[viewerId] || [],
    topCard: state.topCard,
    activeColor: state.activeColor,
    currentTurnIndex: state.currentTurnIndex,
    direction: state.direction,
    pendingDraw: state.pendingDraw,
    pendingDrawType: state.pendingDrawType,
    turnDeadline: state.turnDeadline,
    deckCount: state.deckCount,
    deckDecksUsed: state.deckDecksUsed,
    winnerId: state.winnerId,
    lastEvent: state.lastEvent,
  };
}
