import { SIZE, choose, createGame, place } from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';
import { VIEW, drawBoard, indexAt, pointOf } from './draw.js';

const canvas = document.querySelector('#view');
const ctx = canvas.getContext('2d');
const veil = document.querySelector('#veil');
const card = veil.querySelector('.card');
const seal = document.querySelector('#seal');
const sealText = document.querySelector('#sealText');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const beginBtn = document.querySelector('#begin');
const resultScore = document.querySelector('#resultScore');
const bestLine = document.querySelector('#bestLine');
const bannerEl = document.querySelector('#banner');
const thinkingEl = document.querySelector('#thinking');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const undoBtn = document.querySelector('#undo');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const moveStat = document.querySelector('#moveStat');
const movesEl = document.querySelector('#moves');
const turnChip = document.querySelector('#turnChip');
const turnPip = document.querySelector('#turnPip');
const turnLabel = document.querySelector('#turnLabel');
const blackWinsEl = document.querySelector('#blackWins');
const whiteWinsEl = document.querySelector('#whiteWins');
const modeButtons = [...document.querySelectorAll('.modes button')];

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;

const fx = {
  particles: [],
  ripples: [],
  floaters: [],
  flashes: [],
  shake: 0,
  reduce,
};

const anims = new Map();
const tally = { black: 0, white: 0, streak: 0, best: loadBest() };

let opponent = loadMode();
let state = createGame();
let history = [];
let phase = 'ready';
let thinking = false;
let thinkTimer = 0;
let bannerTimer = 0;
let line = '';
let snapshot = null;
let winLines = [];
let winAt = 0;
let hover = -1;
let cursor = 7 * SIZE + 7;
let showCursor = false;
let pointerInside = false;
let lastFrame = 0;
let veilKey = '';

function loadBest() {
  try {
    return Number(localStorage.getItem('wuziqi-best') || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem('wuziqi-best', String(value));
  } catch {
    /* ignore private-mode storage */
  }
}

function loadMode() {
  try {
    const saved = localStorage.getItem('wuziqi-mode');
    if (saved === 'hot' || saved === 'ai') return saved;
  } catch {
    /* ignore */
  }
  return 'ai';
}

function saveMode() {
  try {
    localStorage.setItem('wuziqi-mode', opponent);
  } catch {
    /* ignore */
  }
}

function collectLines(cells, index) {
  const side = cells[index];
  if (side !== 1 && side !== 2) return [];
  const x = index % SIZE;
  const y = Math.floor(index / SIZE);
  const lines = [];
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const run = [index];
    for (const sign of [1, -1]) {
      for (let step = 1; step < SIZE; step += 1) {
        const nx = x + dx * step * sign;
        const ny = y + dy * step * sign;
        if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) break;
        if (cells[ny * SIZE + nx] !== side) break;
        run.push(ny * SIZE + nx);
      }
    }
    if (run.length >= 5) lines.push(run);
  }
  return lines;
}

function syncWin(startAnim) {
  winLines = state.winner === 1 || state.winner === 2 ? collectLines(state.cells, state.last) : [];
  if (winLines.length && startAnim) winAt = performance.now();
  if (!winLines.length) winAt = 0;
}

function statusText() {
  if (phase === 'ready') {
    return opponent === 'ai' ? '黑先。你執黑，電腦執白。' : '黑先。同機輪流下。';
  }
  if (state.winner === 1) return '黑子連成五子。';
  if (state.winner === 2) return opponent === 'ai' ? '白子連成五子。電腦勝。' : '白子連成五子。';
  if (state.winner === 3) return '和棋。棋盤已滿。';
  if (thinking) return '電腦思考中。';
  return state.turn === 1 ? '輪到黑子。' : '輪到白子。';
}

function moveSentence(mover, index) {
  const x = (index % SIZE) + 1;
  const y = Math.floor(index / SIZE) + 1;
  const who = mover === 1 ? '黑子' : '白子';
  const where = `落在橫 ${x}、縱 ${y}`;
  if (state.winner === mover) return `${who}${where}，連成五子。`;
  if (state.winner === 3) return `${who}${where}。和棋。`;
  const next = thinking ? '電腦思考中。' : state.turn === 1 ? '輪到黑子。' : '輪到白子。';
  return `${who}${where}。${next}`;
}

function speak(next) {
  line = next;
}

function canPlay() {
  if (thinking || state.winner || phase === 'end') return false;
  if (opponent === 'ai' && phase === 'play' && state.turn !== 1) return false;
  return true;
}

function bump(el) {
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
  muteBtn.textContent = '聲音';
}

function veilCopyFor() {
  const hint = coarse ? '點空位落子' : '點空位，或用方向鍵後按 Enter';
  if (phase === 'end' && state.winner === 3) {
    return {
      kicker: '滿盤',
      title: '和棋',
      copy: '棋盤已滿，沒有人連成五子。',
      cta: '再來一局',
      hint: '再來一局，或按 R',
      seal: '和',
    };
  }
  if (phase === 'end' && state.winner === 1) {
    return {
      kicker: '連五',
      title: '黑子勝',
      copy: opponent === 'ai' ? '五子連珠。' : '黑子五子連珠。',
      cta: '再來一局',
      hint: '再來一局，或按 R',
      seal: '勝',
    };
  }
  if (phase === 'end' && state.winner === 2) {
    return {
      kicker: '連五',
      title: '白子勝',
      copy: opponent === 'ai' ? '電腦五子連珠。' : '白子五子連珠。',
      cta: '再來一局',
      hint: '再來一局，或按 R',
      seal: '勝',
    };
  }
  return {
    kicker: '開局',
    title: '五子棋',
    copy: opponent === 'ai' ? '你執黑，電腦執白。\n橫、豎、斜連成五子即勝。' : '兩人同機，黑先。\n橫、豎、斜連成五子即勝。',
    cta: '落子',
    hint,
    seal: '',
  };
}

function renderChrome() {
  const playing = phase === 'play';
  veil.hidden = playing;
  veil.classList.toggle('end', phase === 'end');
  veil.classList.toggle('draw', phase === 'end' && state.winner === 3);
  seal.hidden = phase !== 'end';
  const view = veilCopyFor();
  const key = `${phase}:${state.winner}:${opponent}:${view.title}`;
  if (!playing && key !== veilKey) {
    veilKey = key;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
  }
  if (playing) veilKey = '';
  kicker.textContent = view.kicker;
  veilTitle.textContent = view.title;
  veilCopy.textContent = view.copy;
  beginBtn.textContent = view.cta;
  veilHint.textContent = view.hint;
  if (view.seal) sealText.textContent = view.seal;
  resultScore.hidden = phase !== 'end';
  if (phase === 'end') resultScore.querySelector('strong').textContent = String(state.cells.filter(Boolean).length);
  bestLine.textContent = `對電腦連勝 ${tally.best}`;

  const count = state.cells.filter(Boolean).length;
  if (movesEl.textContent !== String(count)) {
    if (movesEl.textContent !== '') bump(moveStat);
    movesEl.textContent = String(count);
  }
  const label = state.winner === 1 ? '黑勝' : state.winner === 2 ? '白勝' : state.winner === 3 ? '和' : thinking ? '思考' : state.turn === 1 ? '黑' : '白';
  const pipSide = state.winner === 2 || (!state.winner && state.turn === 2) ? 'white' : 'black';
  turnLabel.textContent = label;
  turnPip.className = `pip ${pipSide}`;
  turnChip.classList.toggle('thinking', thinking);
  turnChip.classList.toggle('won', Boolean(state.winner) && state.winner !== 3);
  blackWinsEl.textContent = String(tally.black);
  whiteWinsEl.textContent = String(tally.white);
  document.querySelector('#scoreChip').setAttribute('aria-label', `黑勝 ${tally.black}，白勝 ${tally.white}`);
  for (const button of modeButtons) {
    const on = button.dataset.mode === opponent;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  undoBtn.disabled = history.length === 0;
  thinkingEl.hidden = !thinking;
  const text = line || statusText();
  if (statusEl.textContent !== text) statusEl.textContent = text;
  if (liveEl.textContent !== text) liveEl.textContent = text;
  const who = state.winner === 1 ? '黑子勝' : state.winner === 2 ? '白子勝' : state.winner === 3 ? '和棋' : thinking ? '電腦思考中' : state.turn === 1 ? '輪到黑子' : '輪到白子';
  canvas.setAttribute('aria-label', `十五路棋盤，${who}`);
}

function flashBanner(text) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    bannerEl.hidden = true;
  }, 900);
}

function cancelThink() {
  thinking = false;
  window.clearTimeout(thinkTimer);
}

function recordResult() {
  if (snapshot || !state.winner) return;
  snapshot = { black: tally.black, white: tally.white, streak: tally.streak, best: tally.best };
  if (state.winner === 1) tally.black += 1;
  if (state.winner === 2) tally.white += 1;
  if (opponent === 'ai') {
    if (state.winner === 1) {
      tally.streak += 1;
      if (tally.streak > tally.best) {
        tally.best = tally.streak;
        saveBest(tally.best);
      }
    } else if (state.winner === 2) tally.streak = 0;
  }
}

function revertResult() {
  if (!snapshot) return;
  const bestChanged = tally.best !== snapshot.best;
  tally.black = snapshot.black;
  tally.white = snapshot.white;
  tally.streak = snapshot.streak;
  tally.best = snapshot.best;
  snapshot = null;
  if (bestChanged) saveBest(tally.best);
}

function burst(p, color, count, power) {
  const n = fx.reduce ? Math.min(4, count) : count;
  for (let i = 0; i < n; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const force = power * (0.45 + Math.random() * 0.85);
    fx.particles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(angle) * force,
      vy: Math.sin(angle) * force - 0.12,
      life: 380 + Math.random() * 220,
      max: 600,
      color,
      size: 1.4 + Math.random() * 2.2,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.012,
      kind: Math.random() > 0.5 ? 'spark' : 'dust',
    });
  }
  if (fx.particles.length > 220) fx.particles.splice(0, fx.particles.length - 220);
}

function spawnPlace(index, mover) {
  const p = pointOf(index);
  fx.ripples.push({ x: p.x, y: p.y, radius: 8, life: 380, max: 380, color: 'rgba(90, 48, 20, 0.4)' });
  fx.ripples.push({
    x: p.x,
    y: p.y,
    radius: 4,
    life: 260,
    max: 260,
    color: mover === 1 ? 'rgba(255,255,255,0.35)' : 'rgba(215, 181, 106, 0.7)',
  });
  fx.flashes.push({ x: p.x, y: p.y, radius: 22, life: 140, max: 140 });
  burst(p, mover === 1 ? '#3a2a1c' : '#f7f1e6', fx.reduce ? 4 : 12, 0.2);
}

function spawnWin() {
  const seen = new Set();
  for (const run of winLines) {
    for (const index of run) {
      if (seen.has(index)) continue;
      seen.add(index);
      const p = pointOf(index);
      burst(p, '#e24b42', fx.reduce ? 3 : 9, 0.32);
      burst(p, '#f6e7c4', fx.reduce ? 2 : 5, 0.18);
    }
    if (!run.length) continue;
    let min = run[0];
    let max = run[0];
    for (const index of run) {
      if (index < min) min = index;
      if (index > max) max = index;
    }
    const a = pointOf(min);
    const b = pointOf(max);
    fx.floaters.push({
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      text: '連五',
      life: 1000,
      max: 1000,
      color: '#c4372f',
    });
  }
}

function finishMove(mover) {
  const index = state.last;
  anims.set(index, performance.now());
  const over = Boolean(state.winner);
  thinking = !over && opponent === 'ai' && state.turn === 2;
  spawnPlace(index, mover);
  if (!fx.reduce) fx.shake = Math.max(fx.shake, over ? 7 : 1.5);
  if (over) {
    thinking = false;
    syncWin(true);
    spawnWin();
    play(state.winner === 3 ? 'draw' : 'win');
    recordResult();
    phase = 'end';
    bump(document.querySelector('#scoreChip'));
  } else {
    play(mover === 1 ? 'black' : 'white');
  }
  speak(moveSentence(mover, index));
  renderChrome();
  if (thinking) scheduleAi();
}

function applyMove(next) {
  history.push(state);
  state = next;
  const mover = state.winner && state.winner !== 3 ? state.winner : state.turn === 1 ? 2 : 1;
  finishMove(mover);
}

function scheduleAi() {
  window.clearTimeout(thinkTimer);
  if (opponent !== 'ai' || state.turn !== 2 || state.winner || phase !== 'play') {
    thinking = false;
    return;
  }
  thinking = true;
  thinkTimer = window.setTimeout(answerAi, reduce ? 70 : 420);
}

function answerAi() {
  thinking = false;
  if (opponent !== 'ai' || state.turn !== 2 || state.winner || phase !== 'play') {
    renderChrome();
    return;
  }
  const index = choose(state);
  if (index < 0) {
    renderChrome();
    return;
  }
  const next = place(state, index);
  if (next === state) {
    renderChrome();
    return;
  }
  applyMove(next);
}

function humanPlay(index) {
  if (index < 0 || thinking || state.winner || phase === 'end') return;
  if (opponent === 'ai' && phase === 'play' && state.turn !== 1) return;
  unlock();
  const starting = phase === 'ready';
  const next = place(state, index);
  if (next === state) {
    play('deny');
    if (!fx.reduce) fx.shake = Math.max(fx.shake, 3.4);
    return;
  }
  if (starting) phase = 'play';
  applyMove(next);
}

function clearBoard() {
  cancelThink();
  state = createGame();
  history = [];
  anims.clear();
  fx.particles.length = 0;
  fx.ripples.length = 0;
  fx.floaters.length = 0;
  fx.flashes.length = 0;
  fx.shake = 0;
  winLines = [];
  winAt = 0;
  snapshot = null;
  hover = -1;
  cursor = 7 * SIZE + 7;
}

function begin() {
  unlock();
  play('ui');
  phase = 'play';
  speak(statusText());
  renderChrome();
  canvas.focus();
}

function restartIntoPlay() {
  unlock();
  play('ui');
  phase = 'play';
  clearBoard();
  speak(statusText());
  flashBanner('新局');
  renderChrome();
  canvas.focus();
}

function undoMove() {
  if (!history.length) {
    play('deny');
    return;
  }
  unlock();
  play('ui');
  cancelThink();
  if (snapshot) revertResult();
  let times = 1;
  if (opponent === 'ai' && state.turn === 1 && history.length >= 2) times = 2;
  while (times > 0 && history.length) {
    state = history.pop();
    times -= 1;
  }
  for (const index of [...anims.keys()]) {
    if (!state.cells[index]) anims.delete(index);
  }
  phase = state.winner ? 'end' : 'play';
  syncWin(false);
  flashBanner('已悔棋');
  speak(statusText());
  renderChrome();
}

function localPoint(event) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW,
    y: ((event.clientY - rect.top) / rect.height) * VIEW,
  };
}

function decay(dt) {
  for (const bit of fx.particles) {
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 0.00085 * dt;
    bit.rot += bit.vr * dt;
    bit.life -= dt;
  }
  fx.particles = fx.particles.filter((bit) => bit.life > 0);
  for (const ripple of fx.ripples) {
    ripple.radius += dt * 0.09;
    ripple.life -= dt;
  }
  fx.ripples = fx.ripples.filter((ripple) => ripple.life > 0);
  for (const item of fx.floaters) {
    item.y -= dt * 0.012;
    item.life -= dt;
  }
  fx.floaters = fx.floaters.filter((item) => item.life > 0);
  for (const flash of fx.flashes) flash.life -= dt;
  fx.flashes = fx.flashes.filter((flash) => flash.life > 0);
  if (fx.reduce) fx.shake = 0;
  else fx.shake *= 0.02 ** (dt / 170);
  if (fx.shake < 0.2) fx.shake = 0;
}

function fit() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(w / VIEW, 0, 0, h / VIEW, 0, 0);
  ctx.imageSmoothingEnabled = true;
}

function frame(now) {
  const dt = Math.min(34, lastFrame ? now - lastFrame : 16);
  lastFrame = now;
  fit();
  decay(dt);
  const ghost = pointerInside && hover >= 0 ? hover : showCursor ? cursor : -1;
  canvas.style.cursor = canPlay() ? 'pointer' : 'default';
  drawBoard(ctx, {
    cells: state.cells,
    last: state.last,
    ghost,
    cursor,
    showCursor,
    turn: phase === 'ready' || state.turn === 1 ? 1 : state.turn,
    allowGhost: canPlay(),
    anims,
    now,
    winLines,
    winAt,
    fx,
  });
  window.requestAnimationFrame(frame);
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button != null && event.button !== 0) return;
  unlock();
  showCursor = false;
  const point = localPoint(event);
  if (!point) return;
  humanPlay(indexAt(point.x, point.y));
});

canvas.addEventListener('pointermove', (event) => {
  pointerInside = true;
  if (event.pointerType === 'mouse') showCursor = false;
  const point = localPoint(event);
  hover = point ? indexAt(point.x, point.y) : -1;
});

canvas.addEventListener('pointerleave', () => {
  pointerInside = false;
  hover = -1;
});

canvas.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  const key = event.key;
  const onControl = event.target instanceof Element && event.target.closest('button, a, input, textarea');
  if ((key === ' ' || key === 'Enter') && onControl) return;
  if (key === ' ' || key.startsWith('Arrow')) event.preventDefault();
  if (event.repeat && (key === 'Enter' || key === ' ' || key === 'u' || key === 'U' || key === 'r' || key === 'R')) return;
  if (key === 'm' || key === 'M') {
    unlock();
    setMuted(!isMuted());
    renderMute();
    return;
  }
  if (key === 'r' || key === 'R') {
    unlock();
    if (phase === 'ready') begin();
    else restartIntoPlay();
    return;
  }
  if (key === 'u' || key === 'U' || key === 'Backspace') {
    undoMove();
    return;
  }
  if (key === '1') {
    setOpponent('ai');
    return;
  }
  if (key === '2') {
    setOpponent('hot');
    return;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
    if (phase !== 'play') return;
    showCursor = true;
    canvas.focus();
    const x = cursor % SIZE;
    const y = Math.floor(cursor / SIZE);
    const nx = key === 'ArrowLeft' ? Math.max(0, x - 1) : key === 'ArrowRight' ? Math.min(SIZE - 1, x + 1) : x;
    const ny = key === 'ArrowUp' ? Math.max(0, y - 1) : key === 'ArrowDown' ? Math.min(SIZE - 1, y + 1) : y;
    cursor = ny * SIZE + nx;
    return;
  }
  if (key === ' ' || key === 'Enter') {
    if (phase === 'ready') begin();
    else if (phase === 'end') restartIntoPlay();
    else humanPlay(cursor);
  }
});

function setOpponent(next) {
  if (next !== 'ai' && next !== 'hot') return;
  if (next === opponent && history.length === 0 && !state.cells.some(Boolean) && phase !== 'end') {
    opponent = next;
    saveMode();
    renderChrome();
    return;
  }
  unlock();
  play('ui');
  opponent = next;
  saveMode();
  phase = phase === 'ready' ? 'ready' : 'play';
  clearBoard();
  speak(statusText());
  flashBanner(opponent === 'ai' ? '對電腦' : '同機');
  renderChrome();
}

for (const button of modeButtons) {
  button.addEventListener('click', () => setOpponent(button.dataset.mode));
}

beginBtn.addEventListener('click', () => {
  if (phase === 'end') restartIntoPlay();
  else begin();
});

undoBtn.addEventListener('click', undoMove);

muteBtn.addEventListener('click', () => {
  const next = !isMuted();
  if (!next) unlock();
  setMuted(next);
  renderMute();
});

resetBtn.addEventListener('click', () => {
  unlock();
  play('ui');
  if (phase === 'ready' && !history.length) return;
  phase = 'play';
  clearBoard();
  speak(statusText());
  flashBanner('新局');
  renderChrome();
});

if (new URLSearchParams(location.search).has('debug')) {
  Object.defineProperty(globalThis, '__wuziqi', {
    configurable: true,
    get() {
      return { state, phase, thinking, opponent, history: history.length, tally, place: humanPlay, undo: undoMove, begin };
    },
  });
}

renderMute();
speak(statusText());
renderChrome();
window.requestAnimationFrame(frame);
