export const ROW_LEN = [1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1];
export const HOLE_COUNT = 121;
export const PIECES = 10;

const SQRT3_2 = Math.sqrt(3) / 2;

function buildHoles() {
  const holes = [];
  for (let row = 0; row < ROW_LEN.length; row += 1) {
    const n = ROW_LEN[row];
    for (let col = 0; col < n; col += 1) {
      holes.push({
        id: holes.length,
        row,
        col,
        x: col - (n - 1) / 2,
        y: row * SQRT3_2,
      });
    }
  }
  return holes;
}

export const HOLES = buildHoles();

function keyOf(x, y) {
  return `${x.toFixed(3)},${y.toFixed(3)}`;
}

const BY_POS = new Map(HOLES.map((hole) => [keyOf(hole.x, hole.y), hole.id]));

function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export const NEIGHBORS = HOLES.map((hole) => {
  const list = [];
  for (const other of HOLES) {
    if (other.id === hole.id) continue;
    if (Math.abs(dist2(hole, other) - 1) < 0.04) list.push(other.id);
  }
  return list;
});

export const HOPS = HOLES.map((hole) => {
  const list = [];
  for (const mid of NEIGHBORS[hole.id]) {
    const over = HOLES[mid];
    const land = BY_POS.get(keyOf(over.x * 2 - hole.x, over.y * 2 - hole.y));
    if (land != null) list.push({ over: mid, to: land });
  }
  return list;
});

export const TOP_HOME = HOLES.filter((hole) => hole.row <= 3).map((hole) => hole.id);
export const BOTTOM_HOME = HOLES.filter((hole) => hole.row >= 13).map((hole) => hole.id);

export function homeOf(side) {
  return side === 1 ? BOTTOM_HOME : TOP_HOME;
}

export function targetOf(side) {
  return side === 1 ? TOP_HOME : BOTTOM_HOME;
}

export function createGame() {
  const cells = Array(HOLE_COUNT).fill(0);
  for (const id of BOTTOM_HOME) cells[id] = 1;
  for (const id of TOP_HOME) cells[id] = 2;
  return {
    cells,
    turn: 1,
    winner: 0,
    last: null,
    ply: 0,
  };
}

export function cloneGame(state) {
  return {
    cells: state.cells.slice(),
    turn: state.turn,
    winner: state.winner,
    last: state.last ? { ...state.last, path: state.last.path.slice() } : null,
    ply: state.ply,
  };
}

export function countHome(cells, side) {
  let n = 0;
  for (const id of targetOf(side)) if (cells[id] === side) n += 1;
  return n;
}

export function wonBy(cells, side) {
  return countHome(cells, side) === PIECES;
}

function occupant(cells, id, movingFrom, movingAt) {
  if (id === movingFrom) return 0;
  if (id === movingAt) return 1;
  return cells[id];
}

export function stepsFrom(cells, from) {
  if (!cells[from]) return [];
  return NEIGHBORS[from].filter((to) => !cells[to]);
}

export function hopsFrom(cells, at, movingFrom = at) {
  const out = [];
  for (const hop of HOPS[at]) {
    if (!occupant(cells, hop.over, movingFrom, at)) continue;
    if (occupant(cells, hop.to, movingFrom, at)) continue;
    out.push(hop.to);
  }
  return out;
}

export function reachHops(cells, from) {
  const seen = new Set([from]);
  const parent = new Map();
  const queue = [from];
  while (queue.length) {
    const at = queue.shift();
    for (const to of hopsFrom(cells, at, from)) {
      if (seen.has(to)) continue;
      seen.add(to);
      parent.set(to, at);
      queue.push(to);
    }
  }
  seen.delete(from);
  return { spots: [...seen], parent };
}

export function pathTo(parent, from, to) {
  const path = [to];
  let at = to;
  while (at !== from) {
    at = parent.get(at);
    if (at == null) return null;
    path.push(at);
  }
  path.reverse();
  return path;
}

export function movesOf(cells, from) {
  if (!cells[from]) return [];
  const moves = [];
  for (const to of stepsFrom(cells, from)) {
    moves.push({ from, to, path: [from, to], hop: false });
  }
  const { spots, parent } = reachHops(cells, from);
  for (const to of spots) {
    const path = pathTo(parent, from, to);
    if (path) moves.push({ from, to, path, hop: true });
  }
  return moves;
}

export function allMoves(state) {
  if (state.winner) return [];
  const moves = [];
  for (let id = 0; id < HOLE_COUNT; id += 1) {
    if (state.cells[id] === state.turn) moves.push(...movesOf(state.cells, id));
  }
  return moves;
}

export function applyMove(state, move) {
  if (state.winner || !move) return state;
  const side = state.cells[move.from];
  if (side !== state.turn) return state;
  const legal = movesOf(state.cells, move.from).some((item) => item.to === move.to);
  if (!legal) return state;
  const cells = state.cells.slice();
  cells[move.from] = 0;
  cells[move.to] = side;
  const winner = wonBy(cells, side) ? side : 0;
  return {
    cells,
    turn: winner ? side : side === 1 ? 2 : 1,
    winner,
    last: { from: move.from, to: move.to, path: move.path.slice(), side, hop: Boolean(move.hop) },
    ply: state.ply + 1,
  };
}

function hexDist(a, b) {
  const dx = a.x - b.x;
  const dy = (a.y - b.y) / SQRT3_2;
  return (Math.abs(dx) + Math.abs(dx + dy) + Math.abs(dy)) / 2;
}

function campDist(id, camp) {
  const hole = HOLES[id];
  let best = 99;
  for (const target of camp) {
    const d = hexDist(hole, HOLES[target]);
    if (d < best) best = d;
  }
  return best;
}

const DIST_TOP = HOLES.map((hole) => campDist(hole.id, TOP_HOME));
const DIST_BOTTOM = HOLES.map((hole) => campDist(hole.id, BOTTOM_HOME));

function distTable(side) {
  return side === 1 ? DIST_TOP : DIST_BOTTOM;
}

function tipOf(side) {
  return side === 1 ? 0 : HOLE_COUNT - 1;
}

export function evaluate(state, side) {
  const opp = side === 1 ? 2 : 1;
  const mineDist = distTable(side);
  const theirDist = distTable(opp);
  const mineTarget = new Set(targetOf(side));
  const theirTarget = new Set(targetOf(opp));
  const mineHome = new Set(homeOf(side));
  let score = 0;
  let mineFar = 0;
  let theirFar = 0;
  let mineIn = 0;
  let theirIn = 0;
  let mineStuck = 0;
  for (let id = 0; id < HOLE_COUNT; id += 1) {
    const cell = state.cells[id];
    if (cell === side) {
      const d = mineDist[id];
      score -= d * 14;
      if (d > mineFar) mineFar = d;
      if (mineTarget.has(id)) {
        mineIn += 1;
        score += 36;
        score += (8 - HOLES[id].row) * (side === 1 ? 1.4 : 0);
        score += (HOLES[id].row - 8) * (side === 2 ? 1.4 : 0);
      }
      if (mineHome.has(id)) mineStuck += 1;
      score -= hexDist(HOLES[id], HOLES[tipOf(side)]) * 1.6;
    } else if (cell === opp) {
      const d = theirDist[id];
      score += d * 14;
      if (d > theirFar) theirFar = d;
      if (theirTarget.has(id)) {
        theirIn += 1;
        score -= 36;
      }
      score += hexDist(HOLES[id], HOLES[tipOf(opp)]) * 1.6;
    }
  }
  score -= mineFar * 22;
  score += theirFar * 22;
  score += mineIn * 48;
  score -= theirIn * 52;
  score -= mineStuck * 10;
  if (mineIn === PIECES) score += 100000;
  if (theirIn === PIECES) score -= 100000;
  return score;
}

function moveScore(state, move, side) {
  const next = applyMove(state, move);
  let score = evaluate(next, side);
  const table = distTable(side);
  score += (table[move.from] - table[move.to]) * 18;
  if (move.hop) score += (move.path.length - 1) * 3.5;
  if (targetOf(side).includes(move.to) && !targetOf(side).includes(move.from)) score += 20;
  if (homeOf(side).includes(move.from) && !homeOf(side).includes(move.to)) score += 8;
  if (targetOf(side).includes(move.from) && !targetOf(side).includes(move.to)) score -= 80;
  return { next, score };
}

export function choose(state, rng = Math.random) {
  const moves = allMoves(state);
  if (!moves.length) return null;
  const side = state.turn;
  const ranked = moves.map((move) => {
    const { next, score } = moveScore(state, move, side);
    return { move, next, score };
  });
  ranked.sort((a, b) => b.score - a.score);
  const pool = ranked.slice(0, Math.min(8, ranked.length));
  let best = pool[0];
  let bestScore = -Infinity;
  for (const item of pool) {
    if (item.next.winner === side) return item.move;
    let reply = 0;
    if (!item.next.winner) {
      const answers = allMoves(item.next);
      let worst = Infinity;
      const sample = answers.length > 18 ? answers.filter((_, i) => i % Math.ceil(answers.length / 18) === 0) : answers;
      for (const answer of sample) {
        const after = applyMove(item.next, answer);
        const value = evaluate(after, side);
        if (value < worst) worst = value;
      }
      reply = worst === Infinity ? 0 : worst;
    }
    const total = item.score * 0.42 + reply * 0.58 + rng() * 0.8;
    if (total > bestScore) {
      bestScore = total;
      best = item;
    }
  }
  return best.move;
}

export function findMove(state, from, to) {
  return movesOf(state.cells, from).find((move) => move.to === to) || null;
}
