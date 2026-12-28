export const WIDTH = 400;
export const HEIGHT = 640;
export const RADIUS = 25;
export const DIAMETER = RADIUS * 2;
export const ROW_H = RADIUS * Math.sqrt(3);
export const EVEN_COLS = 8;
export const ODD_COLS = 7;
export const MAX_ROWS = 14;
export const DROP_EVERY = 8;
export const CEILING_Y = 40;
export const DANGER_Y = 528;
export const SHOOTER = { x: WIDTH / 2, y: 574 };
export const SHOT_SPEED = 680;
export const NEXT_BUBBLE = { x: WIDTH - 42, y: HEIGHT - 36 };

export const PALETTE = [
  { id: 1, name: '朱', fill: '#e23d4a', deep: '#8d1424', glow: '#ffb0b6' },
  { id: 2, name: '金', fill: '#f0b429', deep: '#9a6410', glow: '#ffe29a' },
  { id: 3, name: '翠', fill: '#2fbf78', deep: '#0d6a42', glow: '#9af0c4' },
  { id: 4, name: '青', fill: '#3aa0e8', deep: '#145a96', glow: '#a8dcff' },
  { id: 5, name: '紫', fill: '#9b6bff', deep: '#4c2a9a', glow: '#d8c4ff' },
  { id: 6, name: '橙', fill: '#ff7a3a', deep: '#a33a10', glow: '#ffc4a0' },
];

export function colorById(id) {
  return PALETTE.find((tone) => tone.id === id) || PALETTE[0];
}

export function colsIn(row, topWide) {
  const even = row % 2 === 0;
  return even === topWide ? EVEN_COLS : ODD_COLS;
}

export function cellCenter(row, col, topWide, ceilingY = CEILING_Y) {
  const wide = colsIn(row, topWide) === EVEN_COLS;
  const x = wide ? RADIUS + col * DIAMETER : DIAMETER + col * DIAMETER;
  const y = ceilingY + RADIUS + row * ROW_H;
  return { x, y };
}

export function neighbors(row, col, topWide) {
  const wide = colsIn(row, topWide) === EVEN_COLS;
  const deltas = wide
    ? [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]]
    : [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]];
  const out = [];
  for (const [dr, dc] of deltas) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr < 0 || nr >= MAX_ROWS) continue;
    if (nc < 0 || nc >= colsIn(nr, topWide)) continue;
    out.push([nr, nc]);
  }
  return out;
}

function key(row, col) {
  return `${row},${col}`;
}

function cloneGrid(grid) {
  const next = new Map();
  for (const [id, cell] of grid) next.set(id, { ...cell });
  return next;
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function colorsForLevel(level) {
  return Math.min(PALETTE.length, 4 + Math.floor((level - 1) / 2));
}

function rowsForLevel(level) {
  return Math.min(7, 5 + Math.floor((level - 1) / 2));
}

function liveColors(grid) {
  const seen = new Set();
  for (const cell of grid.values()) seen.add(cell.color);
  return [...seen];
}

function randomColor(rng, palette) {
  return pick(rng, palette);
}

export function remaining(game) {
  return game.grid.size;
}

export function lowestBottom(game) {
  let lowest = 0;
  for (const cell of game.grid.values()) {
    const { y } = cellCenter(cell.row, cell.col, game.topWide, game.ceilingY);
    lowest = Math.max(lowest, y + RADIUS);
  }
  return lowest;
}

export function occupied(game, row, col) {
  return game.grid.has(key(row, col));
}

export function cluster(grid, row, col, topWide) {
  const start = grid.get(key(row, col));
  if (!start) return [];
  const seen = new Set([key(row, col)]);
  const queue = [[row, col]];
  const found = [];
  while (queue.length) {
    const [r, c] = queue.pop();
    found.push([r, c]);
    for (const [nr, nc] of neighbors(r, c, topWide)) {
      const id = key(nr, nc);
      const cell = grid.get(id);
      if (!cell || cell.color !== start.color || seen.has(id)) continue;
      seen.add(id);
      queue.push([nr, nc]);
    }
  }
  return found;
}

export function anchored(grid, topWide) {
  const seen = new Set();
  const queue = [];
  for (const cell of grid.values()) {
    if (cell.row !== 0) continue;
    const id = key(cell.row, cell.col);
    seen.add(id);
    queue.push([cell.row, cell.col]);
  }
  while (queue.length) {
    const [r, c] = queue.pop();
    for (const [nr, nc] of neighbors(r, c, topWide)) {
      const id = key(nr, nc);
      if (!grid.has(id) || seen.has(id)) continue;
      seen.add(id);
      queue.push([nr, nc]);
    }
  }
  return seen;
}

export function floatingCells(grid, topWide) {
  const keep = anchored(grid, topWide);
  const loose = [];
  for (const cell of grid.values()) {
    if (!keep.has(key(cell.row, cell.col))) loose.push(cell);
  }
  return loose;
}

function fillBoard(rng, level, topWide) {
  const grid = new Map();
  const palette = PALETTE.slice(0, colorsForLevel(level)).map((tone) => tone.id);
  const rows = rowsForLevel(level);
  for (let row = 0; row < rows; row += 1) {
    const cols = colsIn(row, topWide);
    for (let col = 0; col < cols; col += 1) {
      let color = randomColor(rng, palette);
      const left = grid.get(key(row, col - 1));
      const up = row > 0 ? neighbors(row, col, topWide).map(([nr, nc]) => grid.get(key(nr, nc))).find(Boolean) : null;
      if (left && rng() < 0.42) color = left.color;
      else if (up && rng() < 0.28) color = up.color;
      grid.set(key(row, col), { row, col, color });
    }
  }
  return grid;
}

function nextFromBoard(game) {
  const live = liveColors(game.grid);
  const palette = live.length ? live : PALETTE.slice(0, colorsForLevel(game.level)).map((tone) => tone.id);
  return randomColor(game.rng, palette);
}

export function createGame({ rng = Math.random, level = 1, score = 0 } = {}) {
  const topWide = true;
  const game = {
    rng,
    level,
    score,
    topWide,
    ceilingY: CEILING_Y,
    grid: fillBoard(rng, level, topWide),
    current: 1,
    next: 1,
    shots: 0,
    shotsUntilDrop: DROP_EVERY,
    combo: 0,
    won: false,
    lost: false,
    cleared: 0,
  };
  game.current = nextFromBoard(game);
  game.next = nextFromBoard(game);
  return game;
}

export function swapBubbles(game) {
  if (game.won || game.lost) return game;
  return { ...game, current: game.next, next: game.current };
}

function nearestEmpty(game, x, y, hit) {
  const candidates = [];
  const seen = new Set();
  const consider = (row, col) => {
    if (row < 0 || row >= MAX_ROWS) return;
    if (col < 0 || col >= colsIn(row, game.topWide)) return;
    const id = key(row, col);
    if (seen.has(id) || occupied(game, row, col)) return;
    seen.add(id);
    const center = cellCenter(row, col, game.topWide, game.ceilingY);
    const dist = Math.hypot(center.x - x, center.y - y);
    candidates.push({ row, col, dist, center });
  };

  if (hit) {
    consider(hit.row, hit.col);
    for (const [nr, nc] of neighbors(hit.row, hit.col, game.topWide)) consider(nr, nc);
    for (const [nr, nc] of neighbors(hit.row, hit.col, game.topWide)) {
      for (const [ar, ac] of neighbors(nr, nc, game.topWide)) consider(ar, ac);
    }
  }

  const guessRow = Math.max(0, Math.round((y - game.ceilingY - RADIUS) / ROW_H));
  for (let row = Math.max(0, guessRow - 2); row <= Math.min(MAX_ROWS - 1, guessRow + 2); row += 1) {
    for (let col = 0; col < colsIn(row, game.topWide); col += 1) consider(row, col);
  }

  const attachedOf = (list) => list.find((spot) => {
    if (spot.row === 0) return true;
    return neighbors(spot.row, spot.col, game.topWide).some(([nr, nc]) => occupied(game, nr, nc));
  });

  candidates.sort((a, b) => a.dist - b.dist);
  const nearby = attachedOf(candidates);
  if (nearby) return nearby;

  for (let row = 0; row < MAX_ROWS; row += 1) {
    for (let col = 0; col < colsIn(row, game.topWide); col += 1) consider(row, col);
  }
  candidates.sort((a, b) => a.dist - b.dist);
  return attachedOf(candidates) || candidates[0] || null;
}

export function findHit(game, x, y) {
  let best = null;
  let bestDist = RADIUS * 2;
  for (const cell of game.grid.values()) {
    const center = cellCenter(cell.row, cell.col, game.topWide, game.ceilingY);
    const dist = Math.hypot(center.x - x, center.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = cell;
    }
  }
  return best;
}

export function hitsCeiling(y) {
  return y - RADIUS <= CEILING_Y + 1;
}

export function attachShot(game, x, y) {
  if (game.won || game.lost) return { game, popped: [], fallen: [], landed: null, matched: false };
  const hit = findHit(game, x, y);
  const spot = nearestEmpty(game, x, y, hit);
  if (!spot) {
    return { game, popped: [], fallen: [], landed: null, matched: false };
  }

  const grid = cloneGrid(game.grid);
  grid.set(key(spot.row, spot.col), { row: spot.row, col: spot.col, color: game.current });
  const group = cluster(grid, spot.row, spot.col, game.topWide);
  const popped = [];
  const fallen = [];
  let matched = false;
  let score = game.score;
  let combo = game.combo;

  if (group.length >= 3) {
    matched = true;
    combo += 1;
    for (const [row, col] of group) {
      const cell = grid.get(key(row, col));
      popped.push({ ...cell, ...cellCenter(row, col, game.topWide, game.ceilingY) });
      grid.delete(key(row, col));
    }
    score += popped.length * 10 * combo;
    const loose = floatingCells(grid, game.topWide);
    for (const cell of loose) {
      fallen.push({ ...cell, ...cellCenter(cell.row, cell.col, game.topWide, game.ceilingY) });
      grid.delete(key(cell.row, cell.col));
    }
    score += fallen.length * 20 * combo;
  } else {
    combo = 0;
  }

  const shots = game.shots + 1;
  let shotsUntilDrop = game.shotsUntilDrop - 1;
  const nextGame = {
    ...game,
    grid,
    score,
    combo,
    shots,
    shotsUntilDrop,
    current: game.next,
    next: 1,
    cleared: game.cleared + popped.length + fallen.length,
  };
  nextGame.next = nextFromBoard(nextGame);

  const landed = {
    row: spot.row,
    col: spot.col,
    color: game.current,
    ...cellCenter(spot.row, spot.col, game.topWide, game.ceilingY),
  };

  if (grid.size === 0) {
    nextGame.won = true;
    nextGame.score += 200 + game.level * 50;
  } else if (lowestBottom(nextGame) >= DANGER_Y) {
    nextGame.lost = true;
  }

  return { game: nextGame, popped, fallen, landed, matched };
}

export function dropCeiling(game) {
  if (game.won || game.lost) return { game, dropped: false };
  const topWide = !game.topWide;
  const grid = new Map();
  let overflow = false;
  for (const cell of game.grid.values()) {
    const row = cell.row + 1;
    if (row >= MAX_ROWS) {
      overflow = true;
      continue;
    }
    grid.set(key(row, cell.col), { row, col: cell.col, color: cell.color });
  }
  const palette = liveColors(grid);
  const colors = palette.length ? palette : PALETTE.slice(0, colorsForLevel(game.level)).map((tone) => tone.id);
  const cols = colsIn(0, topWide);
  for (let col = 0; col < cols; col += 1) {
    let color = randomColor(game.rng, colors);
    const left = grid.get(key(0, col - 1));
    if (left && game.rng() < 0.4) color = left.color;
    grid.set(key(0, col), { row: 0, col, color });
  }
  const next = {
    ...game,
    topWide,
    grid,
    ceilingY: CEILING_Y,
    shotsUntilDrop: DROP_EVERY,
  };
  if (overflow || lowestBottom(next) >= DANGER_Y) next.lost = true;
  return { game: next, dropped: true };
}

export function shouldDrop(game) {
  return !game.won && !game.lost && game.shotsUntilDrop <= 0;
}

export function aimVector(angle) {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

export function clampAngle(angle) {
  const min = -Math.PI + 0.18;
  const max = -0.18;
  return Math.max(min, Math.min(max, angle));
}

export function angleFromPointer(x, y) {
  return clampAngle(Math.atan2(y - SHOOTER.y, x - SHOOTER.x));
}

export function traceShot(game, angle, maxPoints = 48) {
  const dir = aimVector(angle);
  let x = SHOOTER.x;
  let y = SHOOTER.y;
  let vx = dir.x;
  let vy = dir.y;
  const points = [{ x, y }];
  const step = 8;
  for (let i = 0; i < 220; i += 1) {
    x += vx * step;
    y += vy * step;
    if (x - RADIUS < 0) {
      x = RADIUS;
      vx = Math.abs(vx);
      points.push({ x, y });
    } else if (x + RADIUS > WIDTH) {
      x = WIDTH - RADIUS;
      vx = -Math.abs(vx);
      points.push({ x, y });
    }
    const hit = findHit(game, x, y);
    if (hit || hitsCeiling(y) || y < CEILING_Y) {
      points.push({ x, y });
      const land = nearestEmpty(game, x, y, hit);
      return { points, land, hit };
    }
    if (i % 3 === 0) points.push({ x, y });
    if (points.length >= maxPoints && i % 3 === 0) {
      /* keep tracing for landing, but cap preview density later */
    }
  }
  points.push({ x, y });
  return { points, land: nearestEmpty(game, x, y, null), hit: null };
}

export function previewPath(game, angle) {
  const traced = traceShot(game, angle);
  const dots = [];
  const pts = traced.points;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.round(dist / 16));
    for (let s = 1; s <= n; s += 1) {
      const t = s / n;
      dots.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return { dots: dots.slice(0, 36), land: traced.land };
}

export function stepFlight(shot, dt) {
  let { x, y, vx, vy } = shot;
  x += vx * dt;
  y += vy * dt;
  let bounced = false;
  if (x - RADIUS < 0) {
    x = RADIUS;
    vx = Math.abs(vx);
    bounced = true;
  } else if (x + RADIUS > WIDTH) {
    x = WIDTH - RADIUS;
    vx = -Math.abs(vx);
    bounced = true;
  }
  return { ...shot, x, y, vx, vy, bounced };
}

export function launchShot(angle, color) {
  const dir = aimVector(angle);
  return {
    x: SHOOTER.x,
    y: SHOOTER.y,
    vx: dir.x * SHOT_SPEED,
    vy: dir.y * SHOT_SPEED,
    color,
    bounced: false,
  };
}

export function flightStuck(game, shot) {
  if (hitsCeiling(shot.y)) return true;
  return Boolean(findHit(game, shot.x, shot.y));
}
