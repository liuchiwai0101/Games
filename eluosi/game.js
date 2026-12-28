export const COLS = 10;
export const ROWS = 20;
export const HIDDEN = 2;
export const HEIGHT = ROWS + HIDDEN;
export const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

const SHAPES = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

const KICKS_JLSTZ = {
  '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};

const KICKS_I = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

const LINE_SCORE = [0, 40, 100, 300, 1200];
const GRAVITY_MS = [
  800, 717, 633, 550, 467, 383, 300, 217, 133, 100,
  83, 83, 83, 67, 67, 67, 50, 50, 50, 33,
];

export function cellsOf(piece) {
  return SHAPES[piece.type][piece.rot].map(([x, y]) => [piece.x + x, piece.y + y]);
}

export function emptyBoard() {
  return Array.from({ length: HEIGHT }, () => Array(COLS).fill(0));
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

function clonePiece(piece) {
  return piece ? { ...piece } : null;
}

export function collides(board, piece) {
  for (const [x, y] of cellsOf(piece)) {
    if (x < 0 || x >= COLS || y >= HEIGHT) return true;
    if (y >= 0 && board[y][x]) return true;
  }
  return false;
}

function shuffle(list, rng) {
  const next = list.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function takeFromBag(game) {
  if (!game.bag.length) game.bag = shuffle(TYPES, game.rng);
  return game.bag.pop();
}

function spawnPiece(type) {
  return { type, rot: 0, x: 3, y: HIDDEN };
}

export function ghostY(board, piece) {
  if (!piece) return 0;
  let y = piece.y;
  while (!collides(board, { ...piece, y: y + 1 })) y += 1;
  return y;
}

export function gravityMs(level) {
  if (level >= GRAVITY_MS.length) return Math.max(16, 33 - (level - 19) * 2);
  return GRAVITY_MS[Math.max(0, level)];
}

export function createGame(rng = Math.random) {
  const game = {
    board: emptyBoard(),
    bag: [],
    queue: [],
    piece: null,
    rng,
    score: 0,
    lines: 0,
    level: 0,
    combo: -1,
    alive: true,
    locked: false,
    lastClear: 0,
    lastGain: 0,
  };
  for (let i = 0; i < 5; i += 1) game.queue.push(takeFromBag(game));
  spawnNext(game);
  return game;
}

export function spawnNext(game) {
  const type = game.queue.shift();
  game.queue.push(takeFromBag(game));
  game.piece = spawnPiece(type);
  game.locked = false;
  if (collides(game.board, game.piece)) {
    game.alive = false;
    game.piece = null;
  }
  return game;
}

function snapshot(game) {
  return {
    ...game,
    board: cloneBoard(game.board),
    bag: game.bag.slice(),
    queue: game.queue.slice(),
    piece: clonePiece(game.piece),
  };
}

export function tryMove(game, dx, dy) {
  if (!game.alive || !game.piece) return { game, moved: false };
  const next = snapshot(game);
  const piece = { ...next.piece, x: next.piece.x + dx, y: next.piece.y + dy };
  if (collides(next.board, piece)) return { game, moved: false };
  next.piece = piece;
  return { game: next, moved: true };
}

export function tryRotate(game, dir = 1) {
  if (!game.alive || !game.piece) return { game, rotated: false };
  const next = snapshot(game);
  const from = next.piece.rot;
  const to = (from + (dir > 0 ? 1 : 3)) % 4;
  const table = next.piece.type === 'I' ? KICKS_I : next.piece.type === 'O' ? null : KICKS_JLSTZ;
  const kicks = table ? table[`${from}>${to}`] : [[0, 0]];
  for (const [kx, ky] of kicks) {
    const piece = { ...next.piece, rot: to, x: next.piece.x + kx, y: next.piece.y - ky };
    if (!collides(next.board, piece)) {
      next.piece = piece;
      return { game: next, rotated: true };
    }
  }
  return { game, rotated: false };
}

export function hardDropDistance(game) {
  if (!game.piece) return 0;
  return ghostY(game.board, game.piece) - game.piece.y;
}

function lockPiece(game) {
  const next = snapshot(game);
  for (const [x, y] of cellsOf(next.piece)) {
    if (y >= 0 && y < HEIGHT && x >= 0 && x < COLS) next.board[y][x] = next.piece.type;
  }
  next.piece = null;
  next.locked = true;
  return next;
}

export function clearLines(game) {
  const next = snapshot(game);
  const kept = next.board.filter((row) => row.some((cell) => !cell));
  const cleared = HEIGHT - kept.length;
  while (kept.length < HEIGHT) kept.unshift(Array(COLS).fill(0));
  next.board = kept;
  next.lastClear = cleared;
  if (cleared) {
    next.lines += cleared;
    next.level = Math.floor(next.lines / 10);
    next.combo += 1;
    const gain = LINE_SCORE[cleared] * (next.level + 1) + (next.combo > 0 ? 50 * next.combo * (next.level + 1) : 0);
    next.score += gain;
    next.lastGain = gain;
  } else {
    next.combo = -1;
    next.lastGain = 0;
  }
  return next;
}

export function lockAndClear(game) {
  if (!game.alive || !game.piece) return game;
  let next = lockPiece(game);
  next = clearLines(next);
  if (next.alive) spawnNext(next);
  return next;
}

export function softDrop(game) {
  const moved = tryMove(game, 0, 1);
  if (!moved.moved) return { game, dropped: false };
  moved.game.score += 1;
  moved.game.lastGain = 1;
  return { game: moved.game, dropped: true };
}

export function hardDrop(game) {
  if (!game.alive || !game.piece) return { game, dist: 0 };
  const dist = hardDropDistance(game);
  const next = snapshot(game);
  next.piece.y += dist;
  next.score += dist * 2;
  next.lastGain = dist * 2;
  return { game: next, dist };
}

export function stepGravity(game) {
  if (!game.alive || !game.piece) return { game, locked: false };
  const moved = tryMove(game, 0, 1);
  if (moved.moved) return { game: moved.game, locked: false };
  return { game, locked: true };
}

export function filledRows(board) {
  const rows = [];
  for (let y = 0; y < HEIGHT; y += 1) {
    if (board[y].every(Boolean)) rows.push(y);
  }
  return rows;
}
