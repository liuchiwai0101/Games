export const MOTIFS = [
  { glyph: '梅', name: '梅花', ink: '#b4233a', glow: '#ffb3bc' },
  { glyph: '蘭', name: '蘭花', ink: '#2f7a52', glow: '#b6e8cc' },
  { glyph: '竹', name: '竹', ink: '#1f7a48', glow: '#9ee0b4' },
  { glyph: '菊', name: '菊花', ink: '#b8860b', glow: '#ffe08a' },
  { glyph: '松', name: '松', ink: '#2a6b4c', glow: '#a6e7b8' },
  { glyph: '鶴', name: '鶴', ink: '#3d5270', glow: '#d5deea' },
  { glyph: '雲', name: '雲', ink: '#4d6280', glow: '#e8eef8' },
  { glyph: '月', name: '月', ink: '#8a6420', glow: '#f0d48a' },
  { glyph: '泉', name: '泉', ink: '#1f6f9a', glow: '#9ad4f5' },
  { glyph: '石', name: '石', ink: '#6a5644', glow: '#e2d0b0' },
  { glyph: '琴', name: '琴', ink: '#6d3f7a', glow: '#e0c4f0' },
  { glyph: '棋', name: '棋', ink: '#8a342c', glow: '#f0b4aa' },
];

export const LEVELS = {
  easy: { id: 'easy', name: '初級', cols: 4, rows: 3, pairs: 6, peek: 2200 },
  mid: { id: 'mid', name: '中級', cols: 4, rows: 4, pairs: 8, peek: 2600 },
  hard: { id: 'hard', name: '高級', cols: 6, rows: 4, pairs: 12, peek: 3200 },
};

export function boardShape(levelId, width = 1280, height = 800) {
  const level = LEVELS[levelId] || LEVELS.mid;
  if (width <= 420 && height >= 740) {
    if (level.id === 'easy') return { cols: 3, rows: 4 };
    if (level.id === 'hard') return { cols: 4, rows: 6 };
  }
  return { cols: level.cols, rows: level.rows };
}

function shuffle(list, rng) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createGame(levelId = 'mid', rng = Math.random) {
  const level = LEVELS[levelId] || LEVELS.mid;
  const motifs = shuffle(MOTIFS.map((_, index) => index), rng).slice(0, level.pairs);
  const deck = shuffle(motifs.concat(motifs), rng);
  return {
    level: level.id,
    cols: level.cols,
    rows: level.rows,
    pairs: level.pairs,
    cards: deck.map((motif, index) => ({
      index,
      motif,
      faceUp: false,
      matched: false,
    })),
    open: [],
    found: 0,
    moves: 0,
    combo: 0,
    won: false,
  };
}

export function canFlip(state, index) {
  const card = state.cards[index];
  if (!card || state.won || card.matched || card.faceUp) return false;
  if (state.open.length >= 2) return false;
  return true;
}

export function flip(state, index) {
  if (!canFlip(state, index)) return { state, event: 'blocked' };
  const cards = state.cards.map((card, i) => (i === index ? { ...card, faceUp: true } : card));
  const open = state.open.concat(index);
  if (open.length < 2) {
    return { state: { ...state, cards, open }, event: 'open' };
  }
  const [a, b] = open;
  const moves = state.moves + 1;
  if (cards[a].motif === cards[b].motif) {
    const nextCards = cards.map((card, i) => (
      i === a || i === b ? { ...card, matched: true, faceUp: true } : card
    ));
    const found = state.found + 1;
    const combo = state.combo + 1;
    return {
      state: {
        ...state,
        cards: nextCards,
        open: [],
        found,
        moves,
        combo,
        won: found === state.pairs,
      },
      event: found === state.pairs ? 'win' : 'match',
      pair: [a, b],
    };
  }
  return {
    state: { ...state, cards, open, moves, combo: 0 },
    event: 'miss',
    pair: [a, b],
  };
}

export function hideOpen(state) {
  if (state.open.length !== 2) return state;
  const [a, b] = state.open;
  if (state.cards[a].matched) return { ...state, open: [] };
  const cards = state.cards.map((card, i) => (
    i === a || i === b ? { ...card, faceUp: false } : card
  ));
  return { ...state, cards, open: [] };
}

export function peekAll(state, faceUp) {
  return {
    ...state,
    cards: state.cards.map((card) => (
      card.matched ? card : { ...card, faceUp }
    )),
    open: [],
  };
}

export function hintPair(state) {
  const hidden = state.cards.filter((card) => !card.matched && !card.faceUp);
  for (let i = 0; i < hidden.length; i += 1) {
    for (let j = i + 1; j < hidden.length; j += 1) {
      if (hidden[i].motif === hidden[j].motif) return [hidden[i].index, hidden[j].index];
    }
  }
  return null;
}

export function scoreFor(combo) {
  return 80 + Math.max(0, combo - 1) * 40;
}
