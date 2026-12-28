export const DIRS = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

export const LEVELS = [
  {
    name: '入倉',
    rows: ['#######', '#     #', '# @$. #', '#     #', '#######'],
  },
  {
    name: '兩箱',
    rows: ['#######', '#     #', '# .$@ #', '# $   #', '# .   #', '#     #', '#######'],
  },
  {
    name: '倉口',
    rows: ['#######', '#. . .#', '# $$$ #', '#  @  #', '#     #', '#######'],
  },
  {
    name: '窄巷',
    rows: ['#######', '#     #', '# .$  #', '### # #', '#  @  #', '#  $ .#', '#     #', '#######'],
  },
  {
    name: '轉角',
    rows: ['########', '#      #', '# .##$ #', '#  @   #', '# $##. #', '#      #', '########'],
  },
  {
    name: '疊位',
    rows: ['#######', '#     #', '# . . #', '# $ $ #', '#  @  #', '# $ $ #', '# . . #', '#######'],
  },
  {
    name: '回廊',
    rows: ['########', '#  .   #', '#  $   #', '# ## # #', '#    # #', '# @$ #.#', '#    # #', '########'],
  },
  {
    name: '隔間',
    rows: ['########', '# .  . #', '# $  $ #', '#  ##  #', '# $  $ #', '# .  . #', '#  @   #', '########'],
  },
  {
    name: '夜班',
    rows: ['########', '#  ..  #', '# $##$ #', '#  @   #', '# $##$ #', '#  ..  #', '########'],
  },
  {
    name: '深庫',
    rows: ['########', '#      #', '# .##. #', '# $  $ #', '#  ##  #', '# $  $ #', '# .##. #', '#  @   #', '########'],
  },
  {
    name: '側門',
    rows: ['  #####', '###   #', '# $ # #', '#  .  #', '##$## #', '#  @ .#', '#   ###', '#####'],
  },
  {
    name: '倉梯',
    rows: ['########', '#.    .#', '# #$$# #', '#  @   #', '# #$$# #', '#.    .#', '########'],
  },
];

export function key(x, y) {
  return `${x},${y}`;
}

export function parseLevel(level) {
  const rows = level.rows;
  const height = rows.length;
  const width = Math.max(...rows.map((row) => row.length));
  const walls = [];
  const goals = [];
  const boxes = [];
  let player = { x: 0, y: 0 };
  for (let y = 0; y < height; y += 1) {
    const row = rows[y].padEnd(width, '#');
    for (let x = 0; x < width; x += 1) {
      const ch = row[x];
      if (ch === '#') walls.push(key(x, y));
      if (ch === '.' || ch === '*' || ch === '+') goals.push(key(x, y));
      if (ch === '$' || ch === '*') boxes.push({ x, y });
      if (ch === '@' || ch === '+') player = { x, y };
    }
  }
  return {
    name: level.name,
    width,
    height,
    walls: new Set(walls),
    goals: new Set(goals),
    boxes,
    player,
    moves: 0,
    pushes: 0,
    won: false,
  };
}

export function cloneState(state) {
  return {
    name: state.name,
    width: state.width,
    height: state.height,
    walls: state.walls,
    goals: state.goals,
    boxes: state.boxes.map((box) => ({ ...box })),
    player: { ...state.player },
    moves: state.moves,
    pushes: state.pushes,
    won: state.won,
  };
}

export function boxAt(state, x, y) {
  return state.boxes.findIndex((box) => box.x === x && box.y === y);
}

export function isWall(state, x, y) {
  return x < 0 || y < 0 || x >= state.width || y >= state.height || state.walls.has(key(x, y));
}

export function onGoal(state, x, y) {
  return state.goals.has(key(x, y));
}

export function placedCount(state) {
  return state.boxes.filter((box) => onGoal(state, box.x, box.y)).length;
}

export function isWon(state) {
  return state.boxes.length > 0 && state.boxes.every((box) => onGoal(state, box.x, box.y));
}

export function canWalk(state, x, y) {
  return !isWall(state, x, y) && boxAt(state, x, y) < 0;
}

export function tryMove(state, dx, dy) {
  if (state.won || Math.abs(dx) + Math.abs(dy) !== 1) return { state, moved: false, pushed: false };
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  if (isWall(state, nx, ny)) return { state, moved: false, pushed: false };
  const hit = boxAt(state, nx, ny);
  if (hit >= 0) {
    const bx = nx + dx;
    const by = ny + dy;
    if (isWall(state, bx, by) || boxAt(state, bx, by) >= 0) {
      return { state, moved: false, pushed: false };
    }
    const next = cloneState(state);
    next.boxes[hit] = { x: bx, y: by };
    next.player = { x: nx, y: ny };
    next.moves += 1;
    next.pushes += 1;
    next.won = isWon(next);
    return { state: next, moved: true, pushed: true, box: hit, from: { x: nx, y: ny }, to: { x: bx, y: by } };
  }
  const next = cloneState(state);
  next.player = { x: nx, y: ny };
  next.moves += 1;
  next.won = isWon(next);
  return { state: next, moved: true, pushed: false };
}

export function walkPath(state, tx, ty) {
  if (!canWalk(state, tx, ty)) return null;
  if (state.player.x === tx && state.player.y === ty) return [];
  const start = key(state.player.x, state.player.y);
  const goal = key(tx, ty);
  const prev = new Map([[start, null]]);
  const queue = [start];
  let i = 0;
  while (i < queue.length) {
    const cur = queue[i];
    i += 1;
    const [x, y] = cur.split(',').map(Number);
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx;
      const ny = y + dy;
      const nk = key(nx, ny);
      if (prev.has(nk) || !canWalk(state, nx, ny)) continue;
      prev.set(nk, { from: cur, dx, dy });
      if (nk === goal) {
        const steps = [];
        let cursor = nk;
        while (cursor !== start) {
          const step = prev.get(cursor);
          steps.push([step.dx, step.dy]);
          cursor = step.from;
        }
        return steps.reverse();
      }
      queue.push(nk);
    }
  }
  return null;
}

export function cornerDeadlock(state) {
  return state.boxes.some((box) => {
    if (onGoal(state, box.x, box.y)) return false;
    const up = isWall(state, box.x, box.y - 1);
    const down = isWall(state, box.x, box.y + 1);
    const left = isWall(state, box.x - 1, box.y);
    const right = isWall(state, box.x + 1, box.y);
    return (up || down) && (left || right);
  });
}

export function loadLevel(index) {
  const level = LEVELS[index];
  if (!level) return null;
  return parseLevel(level);
}
