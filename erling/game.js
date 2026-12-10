export function slideLine(line) {
  const nums = line.filter(Boolean);
  const out = [];
  let score = 0;
  for (let i = 0; i < nums.length; i += 1) {
    if (nums[i] === nums[i + 1]) {
      const value = nums[i] * 2;
      out.push(value);
      score += value;
      i += 1;
    } else out.push(nums[i]);
  }
  while (out.length < 4) out.push(0);
  return { line: out, score };
}

function rotate(cells) {
  const next = Array(16).fill(0);
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) next[x * 4 + (3 - y)] = cells[y * 4 + x];
  }
  return next;
}

function spawn(cells, rng) {
  const empty = [];
  cells.forEach((value, index) => { if (!value) empty.push(index); });
  if (!empty.length) return { cells, spawned: null };
  const next = cells.slice();
  const at = empty[Math.floor(rng() * empty.length)];
  const value = rng() < 0.9 ? 2 : 4;
  next[at] = value;
  return { cells: next, spawned: { at, value } };
}

export function canMove(cells) {
  if (cells.some((value) => !value)) return true;
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const value = cells[y * 4 + x];
      if (x < 3 && cells[y * 4 + x + 1] === value) return true;
      if (y < 3 && cells[(y + 1) * 4 + x] === value) return true;
    }
  }
  return false;
}

export function createGame(rng = Math.random) {
  let cells = Array(16).fill(0);
  cells = spawn(cells, rng).cells;
  cells = spawn(cells, rng).cells;
  return { cells, score: 0, won: false, lost: false, rng };
}

const TURNS = { left: 0, up: 3, right: 2, down: 1 };

function slideTracked(line, origins, row) {
  const packed = [];
  for (let i = 0; i < 4; i += 1) {
    if (line[i]) packed.push({ from: origins[i], value: line[i] });
  }
  const shifts = [];
  const merges = [];
  let write = 0;
  for (let i = 0; i < packed.length; i += 1) {
    const at = row * 4 + write;
    if (i + 1 < packed.length && packed[i].value === packed[i + 1].value) {
      const value = packed[i].value * 2;
      shifts.push({ from: packed[i].from, toRotated: at, value: packed[i].value, merge: true });
      shifts.push({ from: packed[i + 1].from, toRotated: at, value: packed[i + 1].value, merge: true });
      merges.push({ atRotated: at, value });
      i += 1;
    } else {
      shifts.push({ from: packed[i].from, toRotated: at, value: packed[i].value, merge: false });
    }
    write += 1;
  }
  return { shifts, merges };
}

export function move(state, dir) {
  if (state.lost || !Object.prototype.hasOwnProperty.call(TURNS, dir)) return state;
  let cells = state.cells.slice();
  let where = Array.from({ length: 16 }, (_, index) => index);
  const turns = TURNS[dir];
  for (let i = 0; i < turns; i += 1) {
    cells = rotate(cells);
    where = rotate(where);
  }
  let score = 0;
  let changed = false;
  const shifts = [];
  const merges = [];
  const slid = [];
  for (let row = 0; row < 4; row += 1) {
    const line = cells.slice(row * 4, row * 4 + 4);
    const result = slideLine(line);
    score += result.score;
    if (result.line.some((value, index) => value !== line[index])) changed = true;
    const tracked = slideTracked(line, where.slice(row * 4, row * 4 + 4), row);
    shifts.push(...tracked.shifts);
    merges.push(...tracked.merges);
    slid.push(...result.line);
  }
  cells = slid;
  const back = (4 - turns) % 4;
  let pos = Array.from({ length: 16 }, (_, index) => index);
  for (let i = 0; i < back; i += 1) {
    cells = rotate(cells);
    pos = rotate(pos);
  }
  if (!changed) return state;
  const unrotate = Array(16);
  pos.forEach((rotatedIndex, boardIndex) => { unrotate[rotatedIndex] = boardIndex; });
  const born = spawn(cells, state.rng);
  return {
    ...state,
    cells: born.cells,
    score: state.score + score,
    won: state.won || born.cells.some((value) => value >= 2048),
    lost: !canMove(born.cells),
    trace: {
      shifts: shifts.map((shift) => ({
        from: shift.from,
        to: unrotate[shift.toRotated],
        value: shift.value,
        merge: shift.merge,
      })),
      merges: merges.map((merge) => ({ at: unrotate[merge.atRotated], value: merge.value })),
      spawned: born.spawned,
      gained: score,
    },
  };
}
