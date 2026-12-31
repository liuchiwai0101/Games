import { LEVELS, createGame, flagCount, neighbors, reveal, toggleFlag } from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const app = document.querySelector('#app');
const grid = document.querySelector('#grid');
const bezel = document.querySelector('#bezel');
const tray = document.querySelector('#tray');
const canvas = document.querySelector('#fx');
const ctx = canvas.getContext('2d');
const flash = document.querySelector('#flash');
const sweep = document.querySelector('#sweep');
const veil = document.querySelector('#veil');
const card = document.querySelector('#card');
const seal = document.querySelector('#seal');
const sealText = document.querySelector('#sealText');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const resultTime = document.querySelector('#resultTime');
const resultStrong = document.querySelector('#resultStrong');
const bestLine = document.querySelector('#bestLine');
const startBtn = document.querySelector('#go');
const leftEl = document.querySelector('#left');
const timeEl = document.querySelector('#time');
const mineStat = document.querySelector('#mineStat');
const timeStat = document.querySelector('#timeStat');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const face = document.querySelector('#face');
const pauseBtn = document.querySelector('#pause');
const muteBtn = document.querySelector('#mute');
const levelButtons = [...document.querySelectorAll('.seg button')];

const BEST_KEY = 'cailai-best-v1';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;
const HELP = coarse
  ? '點開一格。長按插旗。數字上再點可一次掀開周圍。'
  : '點開一格。右鍵或長按插旗。數字上再點可一次掀開周圍。';
const NUM_COLOR = {
  1: '#7eb6ff',
  2: '#6ed0a0',
  3: '#ff6a5c',
  4: '#c4a6ff',
  5: '#f0a04b',
  6: '#5fd0d8',
  7: '#f6efe4',
  8: '#c2b8ae',
};

const FLAG = '<svg class="glyph" viewBox="0 0 32 32" aria-hidden="true"><path d="M15.5 3.5v25" stroke="#f0e0c8" stroke-width="2.2" stroke-linecap="round"/><path d="M16 5.5h11.5L24 11l3.5 5.5H16z" fill="#e23d32"/><path d="M16 5.5h8.2L22.4 11l1.8 2.8H16z" fill="#ffb0a4" opacity=".45"/></svg>';
const WRONG = '<svg class="glyph" viewBox="0 0 32 32" aria-hidden="true"><path d="M15.5 3.5v25" stroke="#cbb9a4" stroke-width="2.2" stroke-linecap="round"/><path d="M16 5.5h11.5L24 11l3.5 5.5H16z" fill="#8a5a58"/><path d="M6 26 26 6" stroke="#e23d32" stroke-width="2.4" stroke-linecap="round"/></svg>';
const MINE = '<svg class="glyph" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3.2v5.2M16 23.6V28.8M3.2 16h5.2M23.6 16h5.2M6.2 6.2l3.8 3.8M22 22l3.8 3.8M25.8 6.2 22 10M10 22l-3.8 3.8" stroke="#1a120e" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="16" r="6.2" fill="#221812"/><circle cx="13.6" cy="13.6" r="1.7" fill="#fff" opacity=".82"/></svg>';
const BOOM = '<svg class="glyph" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2.4v6M16 23.6V29.6M2.4 16h6M23.6 16H29.6M5.2 5.2l4.2 4.2M22.6 22.6l4.2 4.2M26.8 5.2 22.6 9.4M9.4 22.6 5.2 26.8" stroke="#ffd7a8" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="16" r="6.4" fill="#fff6ea"/><circle cx="16" cy="16" r="3.1" fill="#ff4d3a"/></svg>';
const GLYPH = { flag: FLAG, wrong: WRONG, boom: BOOM, mine: MINE };

const parts = [];
const rings = [];
let shake = 0;
let raf = 0;
let fxOn = false;
let lastFrame = 0;

let level = 'easy';
let state = createGame(LEVELS.easy);
let mode = 'intro';
let shownMode = '';
let record = null;
let originIndex = null;
let cursor = -1;
let keysOn = false;
let pressing = false;
let clockOrigin = 0;
let pausedMs = 0;
let pauseStarted = 0;
let timerId = 0;
let pressTimer = 0;
let press = null;
let suppressClick = false;
let holdStamp = 0;

function bestMap() {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
}

function rememberBest() {
  record = null;
  if (!state.won) return;
  const map = bestMap();
  const time = elapsed();
  const previous = map[level];
  if (previous == null || time < previous) {
    map[level] = time;
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(map));
    } catch {
      /* private mode */
    }
    record = 'new';
  } else if (time === previous) record = 'tie';
  else record = 'slow';
}

function elapsed() {
  if (!clockOrigin) return 0;
  const end = pauseStarted || performance.now();
  return Math.floor(Math.max(0, end - clockOrigin - pausedMs) / 1000);
}

function startClock() {
  if (clockOrigin) return;
  clockOrigin = performance.now();
  timerId = window.setInterval(() => setStrong(timeEl, elapsed()), 200);
}

function stopClock() {
  window.clearInterval(timerId);
  timerId = 0;
}

function pauseClock() {
  if (!clockOrigin || pauseStarted) return;
  pauseStarted = performance.now();
}

function resumeClock() {
  if (!pauseStarted) return;
  pausedMs += performance.now() - pauseStarted;
  pauseStarted = 0;
}

function padValue(name, fallback) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name);
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : fallback;
}

function fit() {
  const gap = state.cols >= 30 ? 1 : 2;
  const bezelPad = padValue('--bezel-pad', 14);
  const trayPad = padValue('--tray-pad', 8);
  const appPad = padValue('--app-pad', 14);
  const chromeX = (bezelPad + trayPad + appPad) * 2;
  const chromeY = window.innerHeight <= 820 ? 196 : 276;
  const preferred = state.cols <= 9 ? 96 : state.cols <= 16 ? 56 : 42;
  const roomW = Math.max(160, window.innerWidth);
  const roomH = Math.max(160, window.innerHeight - chromeY);
  const cellFromW = (roomW - chromeX - Math.max(0, state.cols - 1) * gap) / state.cols;
  const cellFromH = (roomH - (bezelPad + trayPad) * 2 - Math.max(0, state.rows - 1) * gap) / state.rows;
  const maxCell = Math.max(6, Math.min(preferred, cellFromW, cellFromH));
  const gridWant = state.cols * maxCell + Math.max(0, state.cols - 1) * gap;
  const board = Math.ceil(gridWant + (bezelPad + trayPad) * 2);
  app.style.setProperty('--board', `${board}px`);
  grid.style.gap = `${gap}px`;
  grid.style.setProperty('--cols', String(state.cols));
}

function resizeCanvas() {
  const width = Math.max(1, grid.clientWidth);
  const height = Math.max(1, grid.clientHeight);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function chebyshev(a, b) {
  const ac = a % state.cols;
  const ar = Math.floor(a / state.cols);
  const bc = b % state.cols;
  const br = Math.floor(b / state.cols);
  return Math.max(Math.abs(ac - bc), Math.abs(ar - br));
}

function delayFor(index) {
  if (reduce || originIndex == null) return 0;
  return Math.min(8, chebyshev(originIndex, index));
}

function kindOf(cell) {
  const wrong = cell.flagged && !cell.mine && (cell.revealed || !state.alive);
  if (wrong) return 'wrong';
  if (cell.flagged && (!cell.revealed || cell.mine)) return 'flag';
  if (cell.exploded) return 'boom';
  if (cell.revealed && cell.mine) return 'mine';
  if (cell.revealed && cell.count > 0) return `n${cell.count}`;
  if (cell.revealed) return 'empty';
  return 'hidden';
}

function labelOf(cell) {
  if (cell.flagged && !cell.mine && !state.alive) return '旗標錯誤';
  if (cell.flagged && (!cell.revealed || cell.mine)) return '已插旗';
  if (cell.exploded) return '地雷爆炸';
  if (cell.revealed && cell.mine) return '地雷';
  if (cell.revealed && cell.count > 0) return `周圍 ${cell.count} 顆雷`;
  if (cell.revealed) return '空格';
  return '未揭開';
}

function markup(kind, cell) {
  if (GLYPH[kind]) return GLYPH[kind];
  if (kind.startsWith('n')) return `<span class="num">${cell.count}</span>`;
  return '';
}

function paintCell(button, cell, index) {
  const wasRevealed = button.classList.contains('revealed');
  const wasFlagged = button.classList.contains('flagged');
  const kind = kindOf(cell);
  button.classList.toggle('revealed', cell.revealed);
  button.classList.toggle('flagged', kind === 'flag');
  button.classList.toggle('wrong', kind === 'wrong');
  button.classList.toggle('mine', kind === 'mine' || kind === 'boom');
  button.classList.toggle('exploded', kind === 'boom');
  for (let n = 1; n <= 8; n += 1) button.classList.toggle(`n${n}`, kind === `n${n}`);
  if (button.dataset.kind !== kind) {
    button.dataset.kind = kind;
    button.innerHTML = markup(kind, cell);
  }
  button.setAttribute('aria-label', labelOf(cell));
  if (cell.revealed && !wasRevealed && !cell.exploded) {
    button.style.setProperty('--d', String(delayFor(index)));
    button.classList.add('opening');
  } else if (!cell.revealed) button.classList.remove('opening');
  if (kind === 'flag' && !wasFlagged) {
    button.style.setProperty('--d', String(delayFor(index)));
    button.classList.add('planting');
  }
  if (kind !== 'flag') button.classList.remove('planting');
}

function build() {
  grid.style.gridTemplateColumns = `repeat(${state.cols}, minmax(0, 1fr))`;
  grid.setAttribute('aria-rowcount', String(state.rows));
  grid.setAttribute('aria-colcount', String(state.cols));
  grid.replaceChildren();
  state.cells.forEach((cell, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cell';
    button.dataset.index = String(index);
    button.setAttribute('role', 'gridcell');
    button.setAttribute('aria-rowindex', String(Math.floor(index / state.cols) + 1));
    button.setAttribute('aria-colindex', String((index % state.cols) + 1));
    grid.append(button);
    paintCell(button, cell, index);
  });
}

function setStrong(el, value) {
  const text = String(value);
  if (el.textContent === text) return;
  el.textContent = text;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function clearedRatio() {
  if (!state.started) return 0;
  let safe = 0;
  let open = 0;
  for (const cell of state.cells) {
    if (cell.mine) continue;
    safe += 1;
    if (cell.revealed) open += 1;
  }
  return safe ? open / safe : 0;
}

function bestSentence() {
  const name = LEVELS[level].label;
  const best = bestMap()[level];
  if (mode === 'won' && record === 'new') return '新的最快紀錄';
  if (mode === 'won' && record === 'tie') return '追平最快紀錄';
  if (best == null) return `${name}還沒有紀錄`;
  return `${name}最快 ${best} 秒`;
}

function say(text) {
  if (liveEl.textContent === text) return;
  liveEl.textContent = text;
}

function paintVeil() {
  const open = mode !== 'play';
  veil.hidden = !open;
  veil.classList.toggle('intro', mode === 'intro');
  veil.classList.toggle('pause', mode === 'pause');
  veil.classList.toggle('won', mode === 'won');
  veil.classList.toggle('lost', mode === 'lost');
  if (!open) {
    shownMode = mode;
    return;
  }
  seal.hidden = mode !== 'won' && mode !== 'lost';
  resultTime.hidden = mode !== 'won' && mode !== 'lost';
  if (mode === 'intro') {
    kicker.textContent = '勘查';
    veilTitle.textContent = '踩雷';
    veilCopy.textContent = '揭開空格，右鍵或長按插旗。點數字可掀開周圍。第一下不會踩雷。';
    startBtn.textContent = '開始勘查';
    veilHint.hidden = false;
    veilHint.textContent = coarse ? '長按空格插旗' : '右鍵插旗，長按亦可';
    say('夜燈礦場。揭開空格，右鍵或長按插旗。第一下不會踩雷。');
  } else if (mode === 'pause') {
    kicker.textContent = '暫停';
    veilTitle.textContent = '先歇一下';
    veilCopy.textContent = '時間停著，盤面還在。';
    startBtn.textContent = '繼續';
    veilHint.hidden = true;
    say('暫停。');
  } else if (mode === 'won') {
    kicker.textContent = '清空';
    veilTitle.textContent = '平安';
    veilCopy.textContent = '這一盤的地雷都標出來了。';
    resultStrong.textContent = String(elapsed());
    startBtn.textContent = '再勘查';
    sealText.textContent = '安';
    veilHint.hidden = true;
    say(`過關，${elapsed()} 秒。${bestSentence()}`);
  } else if (mode === 'lost') {
    kicker.textContent = '爆裂';
    veilTitle.textContent = '踩中了';
    veilCopy.textContent = '這一格下面是地雷。';
    resultStrong.textContent = String(elapsed());
    startBtn.textContent = '再勘查';
    sealText.textContent = '爆';
    veilHint.hidden = true;
    say(`踩中地雷。用了 ${elapsed()} 秒。`);
  }
  bestLine.textContent = bestSentence();
  if (shownMode !== mode) {
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    shownMode = mode;
  }
}

function paintStatus() {
  if (mode === 'lost') statusEl.textContent = '踩中了。';
  else if (mode === 'won') statusEl.textContent = record === 'new' ? `過關。新紀錄 ${elapsed()} 秒。` : `過關。${elapsed()} 秒。`;
  else if (mode === 'pause') statusEl.textContent = '暫停中。';
  else statusEl.textContent = HELP;
}

function paintMood() {
  let mood = 'idle';
  if (!state.alive) mood = 'dead';
  else if (state.won) mood = 'win';
  else if (pressing && mode === 'play') mood = 'down';
  face.dataset.mood = mood;
}

function paintChrome() {
  const left = state.mines - flagCount(state);
  setStrong(leftEl, left);
  setStrong(timeEl, mode === 'intro' ? 0 : elapsed());
  mineStat.classList.toggle('hot', left < 0);
  mineStat.setAttribute('aria-label', `剩餘 ${left} 顆地雷`);
  timeStat.setAttribute('aria-label', `${elapsed()} 秒`);
  for (const button of levelButtons) {
    const on = button.dataset.level === level;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  pauseBtn.disabled = !(mode === 'pause' || (mode === 'play' && state.started && state.alive && !state.won));
  pauseBtn.textContent = mode === 'pause' ? '繼續' : '暫停';
  pauseBtn.setAttribute('aria-pressed', mode === 'pause' ? 'true' : 'false');
  bezel.dataset.state = mode;
  bezel.style.setProperty('--clear', clearedRatio().toFixed(3));
  grid.setAttribute('aria-disabled', locked() ? 'true' : 'false');
  paintMood();
  paintStatus();
  paintVeil();
  paintCursor();
  paintMute();
}

function render({ fresh = false } = {}) {
  if (fresh || grid.children.length !== state.cells.length) build();
  else state.cells.forEach((cell, index) => paintCell(grid.children[index], cell, index));
  fit();
  paintChrome();
  resizeCanvas();
}

function paintCursor() {
  [...grid.children].forEach((button, index) => {
    button.classList.toggle('cursor', keysOn && index === cursor);
  });
}

function locked() {
  return mode === 'pause' || mode === 'won' || mode === 'lost';
}

function sameBoard(a, b) {
  if (a === b) return true;
  if (a.alive !== b.alive || a.won !== b.won || a.started !== b.started) return false;
  for (let i = 0; i < a.cells.length; i += 1) {
    const left = a.cells[i];
    const right = b.cells[i];
    if (left.revealed !== right.revealed || left.flagged !== right.flagged || left.exploded !== right.exploded) return false;
  }
  return true;
}

function cellCenter(index) {
  const el = grid.children[index];
  if (!el) return { x: grid.clientWidth / 2, y: grid.clientHeight / 2 };
  return {
    x: el.offsetLeft + el.offsetWidth / 2,
    y: el.offsetTop + el.offsetHeight / 2,
  };
}

function spawn(x, y, color, count, speed, kind) {
  const n = reduce ? Math.min(3, count) : count;
  for (let i = 0; i < n; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const force = speed * (0.35 + Math.random() * 0.9);
    parts.push({
      x,
      y,
      vx: Math.cos(angle) * force,
      vy: Math.sin(angle) * force,
      life: 380 + Math.random() * 360,
      max: 740,
      size: kind === 'ember' ? 2.2 + Math.random() * 2.4 : 1.3 + Math.random() * 1.5,
      color,
      kind,
      grav: kind === 'ember' ? -0.015 : 0.035,
    });
  }
  if (parts.length > 260) parts.splice(0, parts.length - 260);
}

function addRing(x, y, color) {
  rings.push({ x, y, r: 8, life: 480, max: 480, color });
}

function flashAt(point) {
  flash.style.background = `radial-gradient(circle at ${point.x}px ${point.y}px, rgba(255,236,220,.7), rgba(190,40,24,.28) 26%, transparent 62%)`;
  flash.classList.remove('go');
  void flash.offsetWidth;
  flash.classList.add('go');
}

function kick() {
  if (fxOn) return;
  fxOn = true;
  lastFrame = 0;
  raf = requestAnimationFrame(loop);
}

function stepFx(dt) {
  const drag = 0.98 ** (dt / 16);
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const part = parts[i];
    part.life -= dt;
    if (part.life <= 0) {
      parts.splice(i, 1);
      continue;
    }
    part.vy += part.grav * dt;
    part.x += part.vx * dt * 0.06;
    part.y += part.vy * dt * 0.06;
    part.vx *= drag;
    part.vy *= drag;
  }
  for (let i = rings.length - 1; i >= 0; i -= 1) {
    const ring = rings[i];
    ring.life -= dt;
    if (ring.life <= 0) {
      rings.splice(i, 1);
      continue;
    }
    ring.r += dt * 0.16;
  }
  if (shake > 0) {
    shake *= 0.84 ** (dt / 16);
    if (reduce || shake <= 0.35) {
      shake = 0;
      bezel.style.transform = '';
    } else {
      bezel.style.transform = `translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px)`;
    }
  }
}

function draw() {
  const width = grid.clientWidth;
  const height = grid.clientHeight;
  ctx.clearRect(0, 0, width, height);
  for (const ring of rings) {
    ctx.globalAlpha = Math.max(0, ring.life / ring.max) * 0.75;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const part of parts) {
    ctx.globalAlpha = Math.max(0, part.life / part.max);
    ctx.fillStyle = part.color;
    if (part.kind === 'ember') {
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
      ctx.fill();
    } else ctx.fillRect(part.x, part.y, part.size, part.size);
  }
  ctx.globalAlpha = 1;
}

function loop(now) {
  const dt = Math.min(34, lastFrame ? now - lastFrame : 16);
  lastFrame = now;
  const busy = parts.length > 0 || rings.length > 0 || shake > 0;
  stepFx(dt);
  if (busy || parts.length || rings.length || shake) {
    draw();
    raf = requestAnimationFrame(loop);
    return;
  }
  draw();
  fxOn = false;
}

function effects(prevRevealed, prevAlive, prevWon) {
  if (prevAlive && !state.alive) {
    const boom = Math.max(0, state.cells.findIndex((cell) => cell.exploded));
    const point = cellCenter(boom);
    spawn(point.x, point.y, '#ffb089', 34, 3.1, 'ember');
    spawn(point.x, point.y, '#fff1d6', 14, 2.1, 'spark');
    addRing(point.x, point.y, '#ffb089');
    shake = reduce ? 0 : 8;
    flashAt(point);
    play('blast');
    kick();
    return;
  }
  if (!prevWon && state.won) {
    const count = reduce ? 8 : 24;
    for (let i = 0; i < count; i += 1) {
      const point = cellCenter(Math.floor(Math.random() * state.cells.length));
      spawn(point.x, point.y, i % 2 ? '#f0c48a' : '#fff1d2', 1, 1.5, 'ember');
    }
    sweep.classList.remove('go');
    void sweep.offsetWidth;
    sweep.classList.add('go');
    play('win');
    kick();
    return;
  }
  const opened = [];
  state.cells.forEach((cell, index) => {
    if (cell.revealed && !prevRevealed[index]) opened.push(index);
  });
  if (!opened.length) return;
  play(opened.length > 8 ? 'flood' : 'dig');
  const cap = reduce ? 6 : 18;
  for (const index of opened.slice(0, cap)) {
    const cell = state.cells[index];
    if (cell.mine) continue;
    const point = cellCenter(index);
    spawn(point.x, point.y, cell.count ? NUM_COLOR[cell.count] : '#d9cbb8', cell.count ? 3 : 2, 0.7, 'spark');
  }
  kick();
}

function apply(next, origin) {
  if (sameBoard(state, next)) {
    const cell = origin == null ? null : state.cells[origin];
    if (cell && (cell.flagged || (cell.revealed && cell.count > 0))) play('deny');
    return false;
  }
  const prevRevealed = state.cells.map((cell) => cell.revealed);
  const prevAlive = state.alive;
  const prevWon = state.won;
  const wasStarted = state.started;
  state = next;
  if (state.started && !wasStarted) startClock();
  if (!state.alive || state.won) {
    stopClock();
    rememberBest();
    mode = state.won ? 'won' : 'lost';
  }
  render();
  effects(prevRevealed, prevAlive, prevWon);
  return true;
}

function begin(silent) {
  if (mode !== 'intro') return;
  mode = 'play';
  if (!silent) play('ui');
  paintChrome();
}

function onReveal(index) {
  if (locked() || index < 0) return;
  if (mode === 'intro') begin(true);
  originIndex = index;
  cursor = index;
  apply(reveal(state, index), index);
}

function onFlag(index) {
  if (locked() || index < 0) return;
  if (mode === 'intro') begin(true);
  const was = state.cells[index]?.flagged;
  originIndex = index;
  cursor = index;
  if (apply(toggleFlag(state, index), index)) play(was ? 'unflag' : 'flag');
}

function reset(nextLevel = level) {
  level = nextLevel;
  state = createGame({ ...LEVELS[level] });
  originIndex = null;
  cursor = -1;
  record = null;
  pressing = false;
  parts.length = 0;
  rings.length = 0;
  shake = 0;
  bezel.style.transform = '';
  flash.classList.remove('go');
  sweep.classList.remove('go');
  stopClock();
  clockOrigin = 0;
  pausedMs = 0;
  pauseStarted = 0;
  if (mode !== 'intro') mode = 'play';
  render({ fresh: true });
}

function restart() {
  play('ui');
  reset(level);
}

function togglePause() {
  if (mode === 'pause') {
    mode = 'play';
    resumeClock();
    play('ui');
  } else if (mode === 'play' && state.alive && !state.won) {
    mode = 'pause';
    pauseClock();
    play('ui');
  } else return;
  paintChrome();
}

function paintMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function setPeek(index, on) {
  const cell = state.cells[index];
  const button = grid.children[index];
  if (!button) return;
  if (!cell.revealed) button.classList.toggle('down', on);
  if (!cell.revealed || cell.count === 0) return;
  button.classList.toggle('down', on);
  for (const n of neighbors(state, index)) grid.children[n]?.classList.toggle('peek', on && !state.cells[n].revealed);
}

function clearPeek() {
  grid.querySelectorAll('.peek, .down').forEach((el) => el.classList.remove('peek', 'down'));
  pressing = false;
  paintMood();
}

function endPress() {
  window.clearTimeout(pressTimer);
  press = null;
  clearPeek();
}

function ensureCursor() {
  if (cursor < 0 || cursor >= state.cells.length) cursor = Math.floor(state.cells.length / 2);
  keysOn = true;
  paintCursor();
}

function moveCursor(dx, dy) {
  if (mode === 'won' || mode === 'lost') return;
  ensureCursor();
  const col = Math.max(0, Math.min(state.cols - 1, (cursor % state.cols) + dx));
  const row = Math.max(0, Math.min(state.rows - 1, Math.floor(cursor / state.cols) + dy));
  cursor = row * state.cols + col;
  paintCursor();
  grid.children[cursor]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

grid.addEventListener('click', (event) => {
  if (suppressClick || event.button !== 0) return;
  const button = event.target.closest('.cell');
  if (!button || locked()) return;
  onReveal(Number(button.dataset.index));
});

grid.addEventListener('contextmenu', (event) => {
  const button = event.target.closest('.cell');
  if (!button) return;
  event.preventDefault();
  if (performance.now() - holdStamp < 450) return;
  onFlag(Number(button.dataset.index));
});

grid.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('.cell');
  if (!button || locked()) return;
  if (event.pointerType === 'mouse') {
    keysOn = false;
    paintCursor();
  }
  if (event.button !== 0) return;
  suppressClick = false;
  const index = Number(button.dataset.index);
  pressing = true;
  paintMood();
  setPeek(index, true);
  if (event.pointerType === 'mouse' || state.cells[index].revealed) return;
  press = { index, x: event.clientX, y: event.clientY };
  pressTimer = window.setTimeout(() => {
    suppressClick = true;
    holdStamp = performance.now();
    press = null;
    onFlag(index);
    clearPeek();
  }, 420);
});

grid.addEventListener('pointermove', (event) => {
  if (!press) return;
  const dx = event.clientX - press.x;
  const dy = event.clientY - press.y;
  if (dx * dx + dy * dy > 64) {
    window.clearTimeout(pressTimer);
    press = null;
  }
});

document.addEventListener('pointerup', endPress);
document.addEventListener('pointercancel', endPress);

startBtn.addEventListener('click', () => {
  unlock();
  if (mode === 'intro') begin(false);
  else if (mode === 'pause') togglePause();
  else restart();
});

face.addEventListener('click', () => {
  unlock();
  restart();
});

pauseBtn.addEventListener('click', () => {
  unlock();
  togglePause();
});

muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  paintMute();
  if (!isMuted()) play('ui');
});

for (const button of levelButtons) {
  button.addEventListener('click', () => {
    unlock();
    const next = button.dataset.level;
    if (next === level && mode !== 'won' && mode !== 'lost') return;
    play('ui');
    reset(next);
  });
}

document.addEventListener('pointerdown', () => unlock(), { passive: true });

document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  unlock();
  const key = event.key;
  if (key === 'm' || key === 'M') {
    event.preventDefault();
    muteBtn.click();
    return;
  }
  if (key === 'r' || key === 'R') {
    event.preventDefault();
    restart();
    return;
  }
  if (key === 'p' || key === 'P') {
    event.preventDefault();
    togglePause();
    return;
  }
  if (key.startsWith('Arrow')) {
    event.preventDefault();
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    moveCursor(dir[0], dir[1]);
    return;
  }
  if (key === 'f' || key === 'F') {
    event.preventDefault();
    ensureCursor();
    onFlag(cursor);
    return;
  }
  if (key === 'Enter' || key === ' ') {
    if (event.target.closest('button, a')) return;
    event.preventDefault();
    if (mode === 'pause') {
      togglePause();
      return;
    }
    if (mode === 'won' || mode === 'lost') {
      restart();
      return;
    }
    if (mode === 'intro' && !keysOn) {
      begin(false);
      return;
    }
    ensureCursor();
    onReveal(cursor);
  }
});

window.addEventListener('resize', () => {
  fit();
  resizeCanvas();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    fxOn = false;
    window.cancelAnimationFrame(raf);
  } else if (parts.length || rings.length || shake) kick();
});

flash.addEventListener('animationend', () => flash.classList.remove('go'));
reset('easy');
paintMute();
