import { conflicts, craft, solved } from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const LEVELS = [
  { id: 'easy', name: '入門', holes: 30 },
  { id: 'normal', name: '標準', holes: 40 },
  { id: 'hard', name: '困難', holes: 48 },
  { id: 'expert', name: '專家', holes: 54 },
];

const BEST_KEY = 'shudu-best';
const LEVEL_KEY = 'shudu-level';
const SAVE_KEY = 'shudu-save';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const app = document.querySelector('#app');
const grid = document.querySelector('#grid');
const fxEl = document.querySelector('#fx');
const bannerEl = document.querySelector('#banner');
const veil = document.querySelector('#veil');
const card = document.querySelector('#card');
const marquee = document.querySelector('#marquee');
const seal = document.querySelector('#seal');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const resultLine = document.querySelector('#resultLine');
const resultTime = document.querySelector('#resultTime');
const resultMeta = document.querySelector('#resultMeta');
const bestLine = document.querySelector('#bestLine');
const primary = document.querySelector('#primary');
const secondary = document.querySelector('#secondary');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const timeEl = document.querySelector('#time');
const missesEl = document.querySelector('#misses');
const missStat = document.querySelector('#missStat');
const filledEl = document.querySelector('#filled');
const fillbar = document.querySelector('#fillbar');
const pauseBtn = document.querySelector('#pause');
const muteBtn = document.querySelector('#mute');
const notesBtn = document.querySelector('#notes');
const hintBtn = document.querySelector('#hint');
const undoBtn = document.querySelector('#undo');
const eraseBtn = document.querySelector('#erase');
const pad = document.querySelector('#pad');
const diffs = document.querySelector('#diffs');

const cells = [];
let levelId = loadLevel();
let puzzle = [];
let solution = [];
let board = [];
let notes = emptyNotes();
let hinted = emptyFlags();
let selected = 0;
let noteMode = false;
let mistakes = 0;
let hints = 0;
let history = [];
let mode = 'start';
let shownMode = '';
let resumeOffer = false;
let pendingLevel = null;
let returnMode = 'play';
let started = false;
let acc = 0;
let ticking = false;
let tickAt = 0;
let best = loadBest();
let record = false;
let flashStatus = '';
let flashTimer = 0;
let bannerTimer = 0;
let shownTime = '';

function emptyNotes() {
  return Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => Array(9).fill(false)));
}

function emptyFlags() {
  return Array.from({ length: 9 }, () => Array(9).fill(false));
}

function levelOf(id) {
  return LEVELS.find((level) => level.id === id) || LEVELS[0];
}

function format(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const seconds = total % 60;
  const minutes = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);
  const padNum = (value) => String(value).padStart(2, '0');
  if (hours) return `${hours}:${padNum(minutes)}:${padNum(seconds)}`;
  return `${padNum(minutes)}:${padNum(seconds)}`;
}

function elapsedNow() {
  return acc + (ticking ? performance.now() - tickAt : 0);
}

function startClock() {
  if (ticking || !started || mode !== 'play') return;
  ticking = true;
  tickAt = performance.now();
}

function stopClock() {
  if (!ticking) return;
  acc = elapsedNow();
  ticking = false;
}

function paintTime() {
  const text = format(elapsedNow());
  if (text === shownTime) return;
  shownTime = text;
  timeEl.textContent = text;
}

function blanks() {
  return puzzle.flat().filter((value) => !value).length;
}

function bestText() {
  const name = levelOf(levelId).name;
  const value = best[levelId];
  if (value == null) return `${name}還沒有紀錄`;
  return `${name}最佳 ${format(value)}`;
}

function dirty() {
  if (mode === 'win') return false;
  if (hints || mistakes) return true;
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      if (board[y][x] !== puzzle[y][x]) return true;
      if (notes[y][x].some(Boolean)) return true;
    }
  }
  return false;
}

function statusLine() {
  if (flashStatus) return flashStatus;
  if (mode === 'win') return '完成。';
  if (mode === 'pause') return '已暫停。';
  if (mode === 'confirm') return '要換題嗎？';
  if (mode === 'start') return resumeOffer ? '上一題還在。' : '選難度，然後開始。';
  if (noteMode) return '筆記模式。再按一次同一個數字就取消。';
  const y = Math.floor(selected / 9);
  const x = selected % 9;
  if (puzzle[y][x]) return `第 ${y + 1} 行第 ${x + 1} 列是題目，不能改。`;
  if (board[y][x]) return `第 ${y + 1} 行第 ${x + 1} 列已填 ${board[y][x]}。可清除後重填。`;
  return `第 ${y + 1} 行第 ${x + 1} 列。填 1 到 9，列、行、宮都不能重複。`;
}

function say(text) {
  liveEl.textContent = text;
}

function flash(text) {
  flashStatus = text;
  statusEl.textContent = text;
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    flashStatus = '';
    statusEl.textContent = statusLine();
  }, 1700);
}

function banner(text) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    bannerEl.hidden = true;
  }, 900);
}

function bump(el) {
  if (!el || reduce) return;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function shake(cell) {
  if (!cell || reduce) return;
  cell.classList.remove('shake');
  void cell.offsetWidth;
  cell.classList.add('shake');
  cell.addEventListener('animationend', () => cell.classList.remove('shake'), { once: true });
}

function popCell(index) {
  const node = cells[index]?.querySelector('.value');
  if (!node || reduce) return;
  node.classList.remove('pop');
  void node.offsetWidth;
  node.classList.add('pop');
  node.addEventListener('animationend', () => node.classList.remove('pop'), { once: true });
}

function spark(cell, kind) {
  if (reduce) return;
  const host = fxEl.getBoundingClientRect();
  const rect = cell ? cell.getBoundingClientRect() : host;
  const x = cell ? rect.left - host.left + rect.width / 2 : host.width / 2;
  const y = cell ? rect.top - host.top + rect.height / 2 : host.height / 2;
  const count = kind === 'win' ? 24 : kind === 'conflict' ? 10 : 8;
  while (fxEl.childElementCount > 70) fxEl.firstElementChild.remove();
  for (let i = 0; i < count; i += 1) {
    const dot = document.createElement('i');
    dot.className = `spark ${kind}`;
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35;
    const dist = 12 + Math.random() * (kind === 'win' ? 54 : 24);
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    dot.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    fxEl.append(dot);
    dot.addEventListener('animationend', () => dot.remove(), { once: true });
  }
}

function sameBox(x, y, sx, sy) {
  return Math.floor(x / 3) === Math.floor(sx / 3) && Math.floor(y / 3) === Math.floor(sy / 3);
}

function paintCell(index, bad) {
  const button = cells[index];
  const x = index % 9;
  const y = Math.floor(index / 9);
  const given = puzzle[y][x] !== 0;
  const value = board[y][x];
  const sx = selected % 9;
  const sy = Math.floor(selected / 9);
  const on = index === selected;
  button.classList.toggle('given', given);
  button.classList.toggle('entry', !given);
  button.classList.toggle('bad', Boolean(bad[y][x]));
  button.classList.toggle('on', on);
  button.classList.toggle('peer', !on && (x === sx || y === sy || sameBox(x, y, sx, sy)));
  button.classList.toggle('twin', Boolean(value) && value === board[sy][sx] && !on);
  button.classList.toggle('hinted', Boolean(hinted[y][x]) && !given);
  button.tabIndex = on ? 0 : -1;
  const valueEl = button.querySelector('.value');
  const text = value ? String(value) : '';
  if (valueEl.textContent !== text) valueEl.textContent = text;
  const marks = button.querySelector('.notes');
  marks.hidden = Boolean(value);
  if (!value) {
    const bits = notes[y][x];
    marks.querySelectorAll('i').forEach((node, bit) => {
      node.textContent = bits[bit] ? String(bit + 1) : '';
      node.classList.toggle('set', bits[bit]);
    });
  }
  let label = `第 ${y + 1} 行第 ${x + 1} 列`;
  if (given) label += `，題目 ${value}`;
  else if (value) label += `，已填 ${value}`;
  else {
    const used = notes[y][x].flatMap((bit, bitIndex) => (bit ? [bitIndex + 1] : []));
    label += used.length ? `，空，筆記 ${used.join(' ')}` : '，空';
  }
  if (bad[y][x]) label += '，與列、行或宮重複';
  if (hinted[y][x] && !given) label += '，提示';
  if (on) label += '，已選';
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function digitInfo(n, bad) {
  let count = 0;
  let hot = false;
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      if (board[y][x] !== n) continue;
      count += 1;
      if (bad[y][x]) hot = true;
    }
  }
  return { count, left: Math.max(0, 9 - count), done: count === 9 && !hot, hot };
}

function renderBoard() {
  const bad = conflicts(board);
  for (let index = 0; index < 81; index += 1) paintCell(index, bad);
  const sx = selected % 9;
  const sy = Math.floor(selected / 9);
  const picked = board[sy][sx];
  pad.querySelectorAll('button').forEach((button) => {
    const n = Number(button.dataset.n);
    const info = digitInfo(n, bad);
    const em = button.querySelector('em');
    em.textContent = info.done ? '齊' : info.hot && info.count > 9 ? '多' : String(info.left);
    button.classList.toggle('done', info.done);
    button.classList.toggle('hot', info.hot);
    button.classList.toggle('picked', picked === n);
    button.disabled = mode !== 'play';
    const label = noteMode
      ? `筆記 ${n}`
      : info.done
        ? `${n} 已齊`
        : `填入 ${n}，還缺 ${info.left}`;
    button.setAttribute('aria-label', label);
  });
  const filled = board.flat().filter(Boolean).length;
  filledEl.textContent = String(filled);
  fillbar.style.width = `${(filled / 81) * 100}%`;
  missesEl.textContent = String(mistakes);
  missStat.classList.toggle('hot', mistakes > 0);
  paintTime();
  if (!flashStatus) statusEl.textContent = statusLine();
  const playing = mode === 'play';
  notesBtn.disabled = !playing;
  hintBtn.disabled = !playing;
  eraseBtn.disabled = !playing;
  undoBtn.disabled = !playing || history.length === 0;
  notesBtn.classList.toggle('on', noteMode);
  notesBtn.setAttribute('aria-pressed', noteMode ? 'true' : 'false');
  app.classList.toggle('noting', noteMode && playing);
  diffs.querySelectorAll('button').forEach((button) => {
    button.classList.toggle('on', button.dataset.level === levelId);
    button.setAttribute('aria-pressed', button.dataset.level === levelId ? 'true' : 'false');
  });
  app.dataset.mode = mode;
  pauseBtn.disabled = mode !== 'play' && mode !== 'pause';
  pauseBtn.textContent = mode === 'pause' ? '繼續' : '暫停';
  pauseBtn.setAttribute('aria-pressed', mode === 'pause' ? 'true' : 'false');
}

function renderVeil() {
  veil.hidden = mode === 'play';
  veil.className = `veil ${mode}`;
  const name = levelOf(levelId).name;
  const open = blanks();
  seal.hidden = mode !== 'win';
  marquee.hidden = mode === 'win';
  resultLine.hidden = mode !== 'win';
  resultMeta.hidden = mode !== 'win';
  bestLine.hidden = mode === 'confirm';
  veilHint.hidden = mode === 'win' || mode === 'confirm';
  secondary.hidden = !(mode === 'confirm' || (mode === 'start' && resumeOffer));
  if (mode === 'start' && resumeOffer) {
    kicker.textContent = '未完';
    veilTitle.textContent = '繼續';
    veilCopy.textContent = '上一題還在盤上。時間會從停下的地方接著算。';
    bestLine.textContent = bestText();
    primary.textContent = '繼續';
    secondary.textContent = '新題';
    veilHint.textContent = '繼續之後，點一格再按數字。';
  } else if (mode === 'start') {
    kicker.textContent = '開卷';
    veilTitle.textContent = '數獨';
    veilCopy.textContent = `${name}，留了 ${open} 個空格。每列、每行、每個九宮都是 1 到 9，不能重複。`;
    bestLine.textContent = bestText();
    primary.textContent = '開始';
    veilHint.textContent = '開始後可直接按數字，或先點一格。';
  } else if (mode === 'pause') {
    kicker.textContent = '暫停';
    veilTitle.textContent = '先擱下';
    veilCopy.textContent = '時間已停，盤面先蓋住。';
    bestLine.textContent = `已用 ${format(elapsedNow())}`;
    primary.textContent = '繼續';
    veilHint.textContent = '再按暫停，或按 P。';
  } else if (mode === 'win') {
    const perfect = mistakes === 0 && hints === 0;
    kicker.textContent = perfect ? '完美' : '完成';
    veilTitle.textContent = '成了';
    resultTime.textContent = format(elapsedNow());
    resultMeta.textContent = `誤 ${mistakes} · 提示 ${hints}`;
    veilCopy.textContent = perfect ? '沒有填錯，也沒有用提示。' : mistakes ? '格子都對上了。' : '沒有填錯。';
    bestLine.textContent = record ? `新的${name}最佳` : bestText();
    primary.textContent = '再來一題';
  } else if (mode === 'confirm') {
    const next = pendingLevel ? levelOf(pendingLevel) : null;
    kicker.textContent = '換題';
    veilTitle.textContent = '這題還沒完';
    veilCopy.textContent = next && next.id !== levelId
      ? `要改去${next.name}嗎？現在填的會清掉。`
      : '要換一題嗎？現在填的會清掉。';
    primary.textContent = '換題';
    secondary.textContent = '留下';
  }
  if (shownMode !== mode) {
    shownMode = mode;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    const focusEl = mode === 'confirm' ? secondary : primary;
    if (mode !== 'play') focusEl.focus({ preventScroll: true });
  }
}

function renderAll() {
  renderBoard();
  renderVeil();
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
  muteBtn.textContent = '聲音';
}

function snapshot() {
  history.push({
    board: board.map((row) => row.slice()),
    notes: notes.map((row) => row.map((cell) => cell.slice())),
    hinted: hinted.map((row) => row.slice()),
    mistakes,
    hints,
    selected,
  });
  if (history.length > 120) history.shift();
}

function arm() {
  if (started) return;
  started = true;
  startClock();
}

function clearPeerNotes(x, y, value) {
  const bit = value - 1;
  for (let i = 0; i < 9; i += 1) {
    notes[y][i][bit] = false;
    notes[i][x][bit] = false;
  }
  const bx = Math.floor(x / 3) * 3;
  const by = Math.floor(y / 3) * 3;
  for (let dy = 0; dy < 3; dy += 1) {
    for (let dx = 0; dx < 3; dx += 1) notes[by + dy][bx + dx][bit] = false;
  }
}

function nextEmpty(from) {
  for (let step = 1; step <= 81; step += 1) {
    const index = (from + step) % 81;
    const y = Math.floor(index / 9);
    const x = index % 9;
    if (!board[y][x]) return index;
  }
  return from;
}

function firstEmpty() {
  for (let index = 0; index < 81; index += 1) {
    const y = Math.floor(index / 9);
    const x = index % 9;
    if (!puzzle[y][x]) return index;
  }
  return 0;
}

function completedUnits(x, y) {
  const row = Array.from({ length: 9 }, (_, i) => [i, y]);
  const col = Array.from({ length: 9 }, (_, i) => [x, i]);
  const bx = Math.floor(x / 3) * 3;
  const by = Math.floor(y / 3) * 3;
  const box = [];
  for (let dy = 0; dy < 3; dy += 1) {
    for (let dx = 0; dx < 3; dx += 1) box.push([bx + dx, by + dy]);
  }
  const clean = (coords) => {
    const seen = new Set();
    for (const [cx, cy] of coords) {
      const value = board[cy][cx];
      if (!value || seen.has(value)) return false;
      seen.add(value);
    }
    return seen.size === 9;
  };
  const units = [];
  if (clean(row)) units.push(['行', row]);
  if (clean(col)) units.push(['列', col]);
  if (clean(box)) units.push(['宮', box]);
  return units;
}

function cheer(units, index) {
  const names = units.map(([label]) => label);
  const text = names.length > 1 ? '連著齊了' : `這一${names[0]}齊了`;
  banner(text);
  play('unit');
  const seen = new Set();
  for (const [, coords] of units) {
    for (const [cx, cy] of coords) {
      const cellIndex = cy * 9 + cx;
      if (seen.has(cellIndex)) continue;
      seen.add(cellIndex);
      const cell = cells[cellIndex];
      cell.classList.remove('unit');
      void cell.offsetWidth;
      cell.classList.add('unit');
      cell.addEventListener('animationend', () => cell.classList.remove('unit'), { once: true });
    }
  }
  spark(cells[index], 'unit');
}

function saveGame() {
  if (mode === 'win' || !started) return;
  const data = {
    v: 1,
    levelId,
    puzzle,
    solution,
    board,
    notes,
    hinted,
    selected,
    noteMode,
    mistakes,
    hints,
    elapsed: Math.round(elapsedNow()),
    started,
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* private mode */
  }
}

function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* private mode */
  }
}

function persistLevel() {
  try {
    localStorage.setItem(LEVEL_KEY, levelId);
  } catch {
    /* private mode */
  }
}

function boardOk(value) {
  return Array.isArray(value)
    && value.length === 9
    && value.every((row) => Array.isArray(row) && row.length === 9 && row.every((n) => Number.isInteger(n) && n >= 0 && n <= 9));
}

function loadSave() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!data || data.v !== 1 || !LEVELS.some((level) => level.id === data.levelId)) return null;
    if (!boardOk(data.puzzle) || !boardOk(data.solution) || !boardOk(data.board)) return null;
    if (!solved(data.solution)) return null;
    if (solved(data.board)) return null;
    for (let y = 0; y < 9; y += 1) {
      for (let x = 0; x < 9; x += 1) {
        if (data.puzzle[y][x] && data.puzzle[y][x] !== data.solution[y][x]) return null;
        if (data.puzzle[y][x] && data.board[y][x] !== data.puzzle[y][x]) return null;
      }
    }
    if (!Array.isArray(data.notes) || data.notes.length !== 9) return null;
    return data;
  } catch {
    return null;
  }
}

function restore(data) {
  levelId = data.levelId;
  puzzle = data.puzzle;
  solution = data.solution;
  board = data.board;
  notes = data.notes;
  hinted = Array.isArray(data.hinted) ? data.hinted : emptyFlags();
  selected = Number.isInteger(data.selected) && data.selected >= 0 && data.selected < 81 ? data.selected : firstEmpty();
  noteMode = Boolean(data.noteMode);
  mistakes = Number.isFinite(data.mistakes) ? data.mistakes : 0;
  hints = Number.isFinite(data.hints) ? data.hints : 0;
  history = [];
  started = Boolean(data.started);
  acc = Number.isFinite(data.elapsed) ? data.elapsed : 0;
  ticking = false;
  resumeOffer = true;
  pendingLevel = null;
  record = false;
  grid.classList.remove('solved');
  mode = 'start';
  shownTime = '';
  renderAll();
  say('上一題還在。');
}

function deal(id, nextMode) {
  const level = levelOf(id);
  let dealt = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const next = craft(Math.random, level.holes);
    if (next.solution && solved(next.solution)) {
      dealt = next;
      break;
    }
  }
  if (!dealt) {
    flash('這次沒有落成，再試一次。');
    return;
  }
  stopClock();
  levelId = level.id;
  puzzle = dealt.puzzle.map((row) => row.slice());
  solution = dealt.solution;
  board = puzzle.map((row) => row.slice());
  notes = emptyNotes();
  hinted = emptyFlags();
  selected = firstEmpty();
  noteMode = false;
  mistakes = 0;
  hints = 0;
  history = [];
  started = false;
  acc = 0;
  resumeOffer = false;
  pendingLevel = null;
  record = false;
  flashStatus = '';
  grid.classList.remove('solved');
  cells.forEach((cell) => {
    const value = cell.querySelector('.value');
    if (value) value.style.animationDelay = '';
  });
  mode = nextMode;
  shownTime = '';
  persistLevel();
  clearSave();
  renderAll();
  say(`${level.name}。每列、每行、每個九宮都是 1 到 9。`);
}

function recordBest() {
  const now = Math.round(elapsedNow());
  const prev = best[levelId];
  if (prev == null || now < prev) {
    best = { ...best, [levelId]: now };
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(best));
    } catch {
      /* private mode */
    }
    return true;
  }
  return false;
}

function finish() {
  stopClock();
  record = recordBest();
  mode = 'win';
  noteMode = false;
  bannerEl.hidden = true;
  window.clearTimeout(bannerTimer);
  fxEl.replaceChildren();
  clearSave();
  grid.classList.add('solved');
  if (!reduce) {
    cells.forEach((cell, index) => {
      const value = cell.querySelector('.value');
      if (value) value.style.animationDelay = `${index * 6}ms`;
    });
  }
  spark(null, 'win');
  play('win');
  renderAll();
  say(`完成。用時 ${format(elapsedNow())}。`);
}

function write(value) {
  if (mode !== 'play') return;
  const y = Math.floor(selected / 9);
  const x = selected % 9;
  const index = y * 9 + x;
  if (puzzle[y][x]) {
    play('lock');
    shake(cells[index]);
    flash('這格是題目，不能改。');
    return;
  }
  if (!value) {
    if (!board[y][x] && notes[y][x].every((bit) => !bit)) return;
    snapshot();
    board[y][x] = 0;
    notes[y][x] = Array(9).fill(false);
    hinted[y][x] = false;
    play('erase');
    arm();
    renderBoard();
    saveGame();
    return;
  }
  if (noteMode) {
    if (board[y][x]) {
      play('lock');
      flash('先清除數字，再記筆記。');
      return;
    }
    snapshot();
    notes[y][x][value - 1] = !notes[y][x][value - 1];
    play('note');
    arm();
    renderBoard();
    saveGame();
    return;
  }
  if (board[y][x] === value) return;
  snapshot();
  board[y][x] = value;
  notes[y][x] = Array(9).fill(false);
  hinted[y][x] = false;
  const clash = conflicts(board)[y][x];
  if (clash) {
    mistakes += 1;
    play('conflict');
    shake(cells[index]);
    spark(cells[index], 'conflict');
    bump(missesEl);
  } else {
    clearPeerNotes(x, y, value);
    play('place');
  }
  arm();
  renderBoard();
  popCell(index);
  if (clash) {
    flash('和同一列、同一行，或同一個九宮重複了。');
    say('這一格重複了。');
    saveGame();
    return;
  }
  if (solved(board)) {
    finish();
    return;
  }
  const units = completedUnits(x, y);
  if (units.length) cheer(units, index);
  selected = nextEmpty(index);
  renderBoard();
  if (document.activeElement?.classList.contains('cell')) cells[selected].focus({ preventScroll: true });
  saveGame();
}

function findHintCell() {
  for (let index = 0; index < 81; index += 1) {
    const y = Math.floor(index / 9);
    const x = index % 9;
    if (!board[y][x]) return [x, y];
  }
  for (let index = 0; index < 81; index += 1) {
    const y = Math.floor(index / 9);
    const x = index % 9;
    if (board[y][x] !== solution[y][x]) return [x, y];
  }
  return null;
}

function giveHint() {
  if (mode !== 'play') return;
  let y = Math.floor(selected / 9);
  let x = selected % 9;
  if (puzzle[y][x] || board[y][x] === solution[y][x]) {
    const found = findHintCell();
    if (!found) return;
    [x, y] = found;
  }
  snapshot();
  const value = solution[y][x];
  board[y][x] = value;
  notes[y][x] = Array(9).fill(false);
  hinted[y][x] = true;
  hints += 1;
  selected = y * 9 + x;
  if (!conflicts(board)[y][x]) clearPeerNotes(x, y, value);
  arm();
  play('hint');
  renderBoard();
  popCell(selected);
  spark(cells[selected], 'hint');
  if (solved(board)) {
    finish();
    return;
  }
  saveGame();
  flash('提示填上了一格。');
  say('提示填上了一格。');
}

function undo() {
  if (mode !== 'play' || !history.length) return;
  const snap = history.pop();
  board = snap.board;
  notes = snap.notes;
  hinted = snap.hinted;
  mistakes = snap.mistakes;
  hints = snap.hints;
  selected = snap.selected;
  play('undo');
  renderBoard();
  saveGame();
  say('已撤銷。');
}

function toggleNotes() {
  if (mode !== 'play') return;
  noteMode = !noteMode;
  play('ui');
  renderBoard();
  flash(noteMode ? '筆記開了。數字先記在格子裡。' : '筆記關了。數字會直接填進去。');
}

function move(key, edge) {
  const y = Math.floor(selected / 9);
  const x = selected % 9;
  const next = {
    ArrowLeft: [x - 1, y],
    ArrowRight: [x + 1, y],
    ArrowUp: [x, y - 1],
    ArrowDown: [x, y + 1],
  }[key];
  const [nx, ny] = next;
  if (nx < 0 || ny < 0 || nx > 8 || ny > 8) {
    if (edge) shake(cells[selected]);
    return;
  }
  selected = ny * 9 + nx;
  flashStatus = '';
  renderBoard();
  cells[selected].focus({ preventScroll: true });
}

function togglePause() {
  if (mode === 'play') {
    stopClock();
    mode = 'pause';
    play('ui');
    renderAll();
    say('已暫停。');
    saveGame();
    return;
  }
  if (mode === 'pause') {
    mode = 'play';
    if (started) startClock();
    play('ui');
    renderAll();
    say('繼續。');
  }
}

function askConfirm(nextLevel) {
  pendingLevel = nextLevel;
  returnMode = mode === 'pause' ? 'pause' : 'play';
  stopClock();
  mode = 'confirm';
  play('ui');
  renderAll();
}

function cancelConfirm() {
  pendingLevel = null;
  mode = returnMode;
  if (mode === 'play' && started) startClock();
  play('ui');
  renderAll();
}

function requestNew() {
  if (mode === 'confirm') return;
  play('ui');
  if (dirty()) askConfirm(null);
  else deal(levelId, mode === 'start' ? 'start' : 'play');
}

function loadLevel() {
  try {
    const id = localStorage.getItem(LEVEL_KEY);
    return LEVELS.some((level) => level.id === id) ? id : 'easy';
  } catch {
    return 'easy';
  }
}

function loadBest() {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    const next = {};
    for (const level of LEVELS) {
      const value = raw[level.id];
      if (Number.isFinite(value) && value >= 0) next[level.id] = value;
    }
    return next;
  } catch {
    return {};
  }
}

function buildGrid() {
  grid.replaceChildren();
  cells.length = 0;
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'cell';
      if (x % 3 === 2 && x !== 8) button.classList.add('bx');
      if (y % 3 === 2 && y !== 8) button.classList.add('by');
      const value = document.createElement('span');
      value.className = 'value';
      value.setAttribute('aria-hidden', 'true');
      const marks = document.createElement('span');
      marks.className = 'notes';
      marks.setAttribute('aria-hidden', 'true');
      for (let n = 1; n <= 9; n += 1) {
        const mark = document.createElement('i');
        marks.append(mark);
      }
      button.append(value, marks);
      cells.push(button);
      grid.append(button);
    }
  }
}

function loop() {
  paintTime();
  requestAnimationFrame(loop);
}

grid.addEventListener('click', (event) => {
  const button = event.target.closest('.cell');
  if (!button || mode !== 'play') return;
  unlock();
  const index = cells.indexOf(button);
  if (index < 0) return;
  selected = index;
  flashStatus = '';
  play('select');
  renderBoard();
});

pad.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  unlock();
  write(Number(button.dataset.n));
});

notesBtn.addEventListener('click', () => { unlock(); toggleNotes(); });
hintBtn.addEventListener('click', () => { unlock(); giveHint(); });
undoBtn.addEventListener('click', () => { unlock(); undo(); });
eraseBtn.addEventListener('click', () => { unlock(); write(0); });
pauseBtn.addEventListener('click', () => { unlock(); togglePause(); });
document.querySelector('#reset').addEventListener('click', () => { unlock(); requestNew(); });
muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  renderMute();
});

diffs.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const id = button.dataset.level;
  if (!id || id === levelId || mode === 'confirm') return;
  unlock();
  play('ui');
  if ((mode === 'play' || mode === 'pause' || (mode === 'start' && resumeOffer)) && dirty()) {
    askConfirm(id);
    return;
  }
  deal(id, mode === 'play' || mode === 'pause' ? 'play' : 'start');
});

primary.addEventListener('click', () => {
  unlock();
  play('ui');
  if (mode === 'start' || mode === 'pause') {
    const continuing = mode === 'pause' || resumeOffer;
    resumeOffer = false;
    mode = 'play';
    if (started) startClock();
    renderAll();
    say(continuing ? '繼續。' : '開始。選一格，再按數字。');
    return;
  }
  if (mode === 'win') {
    deal(levelId, 'play');
    return;
  }
  if (mode === 'confirm') deal(pendingLevel || levelId, 'play');
});

secondary.addEventListener('click', () => {
  unlock();
  if (mode === 'confirm') {
    cancelConfirm();
    return;
  }
  if (mode === 'start') deal(levelId, 'start');
});

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (key.startsWith('Arrow')) {
    event.preventDefault();
    if (mode !== 'play') return;
    unlock();
    if (!event.repeat) play('select');
    move(key, !event.repeat);
    return;
  }
  if (event.repeat) return;
  const lower = key.toLowerCase();
  if (key >= '1' && key <= '9') {
    unlock();
    write(Number(key));
    return;
  }
  if (key === 'Backspace' || key === 'Delete' || key === '0') {
    event.preventDefault();
    unlock();
    write(0);
    return;
  }
  if (lower === 'n') { unlock(); toggleNotes(); return; }
  if (lower === 'u') { unlock(); undo(); return; }
  if (lower === 'h') { unlock(); giveHint(); return; }
  if (lower === 'p') { unlock(); togglePause(); return; }
  if (lower === 'm') {
    unlock();
    setMuted(!isMuted());
    renderMute();
    return;
  }
  if (lower === 'r') { unlock(); requestNew(); return; }
  if (key === 'Enter' || key === ' ') {
    if (mode === 'play') {
      if (key === ' ') event.preventDefault();
      return;
    }
    if (event.target.closest && event.target.closest('button, a')) return;
    event.preventDefault();
    primary.click();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopClock();
  else startClock();
});

buildGrid();
renderMute();
const saved = loadSave();
if (saved) restore(saved);
else deal(levelId, 'start');
requestAnimationFrame(loop);
