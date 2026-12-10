import { GRID, OPPOSITE, aimed, queueTurn, startGame, step, tickMs } from './game.js';
import { UNIT, VIEW, drawFrame } from './draw.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const canvas = document.querySelector('#board');
const ctx = canvas.getContext('2d', { alpha: false });
const veil = document.querySelector('#veil');
const card = document.querySelector('#card');
const seal = document.querySelector('#seal');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const startBtn = document.querySelector('#start');
const resultScore = document.querySelector('#resultScore');
const bestLine = document.querySelector('#bestLine');
const bannerEl = document.querySelector('#banner');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const pauseBtn = document.querySelector('#pause');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const lengthEl = document.querySelector('#length');
const paceEl = document.querySelector('#pace');
const paceBar = document.querySelector('#pacebar');
const paceStat = document.querySelector('#paceStat');
const scoreStat = document.querySelector('#scoreStat');
const lengthStat = document.querySelector('#lengthStat');

const BEST_KEY = 'tanshe-best-v1';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const dpr = Math.min(2.5, window.devicePixelRatio || 1);

canvas.width = Math.round(VIEW * dpr);
canvas.height = Math.round(VIEW * dpr);

const KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
};

let best = 0;
try {
  best = Number(localStorage.getItem(BEST_KEY) || 0);
} catch {
  best = 0;
}

let state = startGame({ size: GRID });
let prev = state.snake.map((part) => ({ ...part }));
let mode = 'attract';
let acc = 0;
let last = 0;
let queued = null;
let crash = null;
let deathAge = 0;
let cause = 'wall';
let ateFlash = 0;
let shake = 0;
let hurt = 0;
let foodBorn = performance.now();
let bannerUntil = 0;
let pointer = null;
const fx = { particles: [], ripples: [], floaters: [] };

function px(cell) {
  return { x: (cell.x + 0.5) * UNIT, y: (cell.y + 0.5) * UNIT };
}

function remember(old, next) {
  return next.map((_, index) => ({ ...old[Math.min(index, old.length - 1)] }));
}

function trimFx() {
  if (fx.particles.length > 320) fx.particles.splice(0, fx.particles.length - 320);
}

function burst(x, y, colors, count, power) {
  const n = reduce ? Math.min(6, count) : count;
  for (let i = 0; i < n; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const force = power * (0.45 + Math.random() * 0.9);
    fx.particles.push({
      x,
      y,
      vx: Math.cos(angle) * force,
      vy: Math.sin(angle) * force - 0.04,
      life: 460 + Math.random() * 280,
      max: 740,
      color: colors[i % colors.length],
      w: 4 + Math.random() * 7,
      h: 3 + Math.random() * 6,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.01,
      kind: Math.random() > 0.45 ? 'shard' : 'spark',
    });
  }
  trimFx();
}

function ripple(x, y, color) {
  fx.ripples.push({ x, y, radius: 8, life: 360, max: 360, color });
}

function floater(x, y, text, color) {
  fx.floaters.push({ x, y, text, color, life: 700, max: 700 });
}

function bump(el) {
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function say(text) {
  liveEl.textContent = text;
}

function banner(text, hot) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('hot', Boolean(hot));
  bannerUntil = performance.now() + 720;
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function renderHud(animate) {
  scoreEl.textContent = String(state.score);
  lengthEl.textContent = String(state.snake.length);
  const pace = 150 / tickMs(state.score);
  const maxPace = 150 / 70;
  paceEl.textContent = pace.toFixed(1);
  paceBar.style.width = `${(pace / maxPace) * 100}%`;
  paceStat.classList.toggle('hot', pace >= 1.75);
  paceStat.setAttribute('aria-label', `步速 ${pace.toFixed(1)}`);
  bestLine.textContent = `最佳 ${best}`;
  if (animate && state.score > best) {
    best = state.score;
    bestEl.textContent = String(best);
    bestLine.textContent = `最佳 ${best}`;
    try {
      localStorage.setItem(BEST_KEY, String(best));
    } catch {
      /* ignore */
    }
  }
}

function veilCopyFor() {
  if (mode === 'pause') {
    return {
      kicker: '暫停',
      title: '歇一口氣',
      copy: '身子還停在園子裡。',
      cta: '繼續',
      hint: '空白鍵或 P 繼續',
      status: '已暫停',
      live: '暫停。',
    };
  }
  if (mode === 'lost') {
    const wall = cause === 'wall';
    return {
      kicker: wall ? '撞牆' : '咬到自己',
      title: '這一盤終了',
      copy: `身子長到 ${state.snake.length} 節。`,
      cta: '再來一局',
      hint: '空白鍵再來',
      status: wall ? '撞上了園牆' : '咬到自己了',
      live: `這一盤終了。${wall ? '撞牆' : '咬到自己'}。得分 ${state.score}，長度 ${state.snake.length}。`,
    };
  }
  return {
    kicker: '墨竹園',
    title: '貪吃蛇',
    copy: '吃下果子就長一節。\n別撞牆，也別咬到自己。',
    cta: '開局',
    hint: '方向鍵、WASD，或在盤上滑動',
    status: '按開局開始',
    live: '開局前。吃果子長一節，別撞牆，別咬到自己。',
  };
}

function renderVeil() {
  const playing = mode === 'play' || mode === 'dying';
  veil.hidden = playing;
  veil.classList.toggle('lost', mode === 'lost');
  veil.classList.toggle('pause', mode === 'pause');
  seal.hidden = mode !== 'lost';
  if (mode === 'lost') {
    resultScore.hidden = false;
    resultScore.querySelector('strong').textContent = String(state.score);
  } else {
    resultScore.hidden = true;
  }
  const view = veilCopyFor();
  if (!playing) {
    kicker.textContent = view.kicker;
    veilTitle.textContent = view.title;
    veilCopy.textContent = view.copy;
    startBtn.textContent = view.cta;
    veilHint.textContent = view.hint;
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    say(view.live);
  }
  statusEl.textContent = view.status;
  pauseBtn.textContent = mode === 'pause' ? '繼續' : '暫停';
  pauseBtn.disabled = mode !== 'play' && mode !== 'pause';
  if (playing) bannerEl.hidden = mode !== 'play';
}

function hidePlayChrome() {
  veil.hidden = true;
  pauseBtn.disabled = false;
  pauseBtn.textContent = '暫停';
  statusEl.textContent = '別撞牆，別咬到自己';
}

function begin() {
  unlock();
  state = startGame({ size: GRID });
  prev = state.snake.map((part) => ({ ...part }));
  mode = 'play';
  acc = 0;
  queued = null;
  crash = null;
  deathAge = 0;
  ateFlash = 0;
  shake = 0;
  hurt = 0;
  fx.particles.length = 0;
  fx.ripples.length = 0;
  fx.floaters.length = 0;
  foodBorn = performance.now();
  bannerEl.hidden = true;
  play('start');
  renderHud(false);
  hidePlayChrome();
  say('開局。吃果子長一節，別撞牆，別咬到自己。');
}

function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  play('pause');
  renderVeil();
}

function resume() {
  if (mode !== 'pause') return;
  mode = 'play';
  hidePlayChrome();
  say('繼續。');
}

function finishDeath() {
  if (mode !== 'dying') return;
  mode = 'lost';
  shake = 0;
  renderVeil();
}

function onEat(cell) {
  const point = px(cell);
  burst(point.x, point.y, ['#ffb067', '#fff1c8', '#8cf0c4', '#ff6a45'], 20, 0.28);
  ripple(point.x, point.y, 'rgba(255, 196, 140, 0.95)');
  floater(point.x, point.y - 8, '+1', '#fff6df');
  ateFlash = 1;
  shake = Math.max(shake, 4);
  const record = state.score > best;
  banner(record ? '新紀錄' : '長一節', record);
  play(record ? 'record' : 'eat', state.score);
  if (navigator.vibrate && !reduce) navigator.vibrate(12);
  bump(scoreStat);
  bump(lengthStat);
  renderHud(true);
  foodBorn = performance.now();
}

function onDeath(aim) {
  cause = aim.x < 0 || aim.y < 0 || aim.x >= state.size || aim.y >= state.size ? 'wall' : 'bite';
  crash = { x: aim.x, y: aim.y };
  deathAge = 0;
  queued = null;
  mode = 'dying';
  pauseBtn.disabled = true;
  statusEl.textContent = cause === 'wall' ? '撞上了園牆' : '咬到自己了';
  play(cause);
  if (navigator.vibrate && !reduce) navigator.vibrate(36);
}

function shed() {
  const colors = cause === 'wall'
    ? ['#e7fff4', '#8fd8b4', '#fff6df', '#ff8d97']
    : ['#ff8d97', '#e7fff4', '#fff6df', '#d6452a'];
  const stride = Math.max(1, Math.floor(state.snake.length / 10));
  for (let i = 0; i < state.snake.length; i += stride) {
    const point = px(state.snake[i]);
    burst(point.x, point.y, colors, i === 0 ? 16 : 6, i === 0 ? 0.34 : 0.16);
  }
  const head = px(state.snake[0]);
  ripple(head.x, head.y, 'rgba(255, 120, 128, 0.9)');
}

function advance() {
  const old = state.snake.map((part) => ({ ...part }));
  const before = state.score;
  const eaten = state.food ? { ...state.food } : null;
  const next = step(state);
  if (!next.alive) {
    prev = next.snake.map((part) => ({ ...part }));
    state = next;
    onDeath(aimed(next));
    return;
  }
  prev = remember(old, next.snake);
  state = next;
  if (queued) {
    const dir = queued;
    queued = null;
    state = queueTurn(state, dir);
  }
  if (state.score > before && eaten) onEat(eaten);
}

function turn(dir) {
  if (!dir || mode === 'dying') return;
  if (mode === 'pause') return;
  if (mode !== 'play') begin();
  if (mode !== 'play' || !state.alive) return;
  if (!state.pending) {
    state = queueTurn(state, dir);
    return;
  }
  if (dir !== state.pending && OPPOSITE[state.pending] !== dir) queued = dir;
}

function updateFx(dt) {
  for (const bit of fx.particles) {
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 0.0009 * dt;
    bit.life -= dt;
    bit.rot += bit.vr * dt;
  }
  fx.particles = fx.particles.filter((bit) => bit.life > 0);
  for (const ring of fx.ripples) {
    ring.radius += dt * 0.14;
    ring.life -= dt;
  }
  fx.ripples = fx.ripples.filter((ring) => ring.life > 0);
  for (const item of fx.floaters) {
    item.y -= dt * 0.06;
    item.life -= dt;
  }
  fx.floaters = fx.floaters.filter((item) => item.life > 0);
  ateFlash = Math.max(0, ateFlash - dt / 200);
  if (mode === 'dying') {
    const k = Math.min(1, deathAge / 520);
    shake = (1 - k) * 16;
    hurt = 0.35 + k * 0.65;
    if (deathAge > 140 && deathAge - dt <= 140) shed();
  } else if (mode === 'lost') {
    shake = 0;
    hurt = Math.max(0.2, hurt - dt / 700);
  } else {
    shake = Math.max(0, shake - dt * 0.03);
    hurt = Math.max(0, hurt - dt / 280);
  }
}

function displaySnake(t) {
  return state.snake.map((part, index) => {
    const from = prev[index] || part;
    const glide = reduce ? 1 : t;
    return {
      x: from.x + (part.x - from.x) * glide,
      y: from.y + (part.y - from.y) * glide,
    };
  });
}

function frame(now) {
  const dt = Math.min(48, now - (last || now));
  last = now;
  if (mode === 'play') {
    acc += dt;
    const interval = tickMs(state.score);
    if (acc >= interval) {
      acc -= interval;
      advance();
    }
  } else if (mode === 'dying') {
    deathAge += dt;
    if (deathAge > 560) finishDeath();
  }
  updateFx(dt);
  if (!bannerEl.hidden && now > bannerUntil) bannerEl.hidden = true;
  const interval = tickMs(state.score);
  const t = mode === 'play' ? Math.min(1, acc / interval) : 1;
  const lunge = mode === 'dying' || mode === 'lost' ? Math.min(1, deathAge / 220) : 0;
  drawFrame(ctx, {
    snake: displaySnake(t),
    food: state.food,
    foodBorn,
    time: now,
    flash: ateFlash,
    hurt,
    shake,
    crash,
    lunge,
    particles: fx.particles,
    ripples: fx.ripples,
    floaters: fx.floaters,
    reduce,
    dpr,
  });
  requestAnimationFrame(frame);
}

startBtn.addEventListener('click', () => {
  unlock();
  if (mode === 'pause') resume();
  else if (mode === 'dying') finishDeath();
  else begin();
});

pauseBtn.addEventListener('click', () => {
  unlock();
  if (mode === 'play') pause();
  else if (mode === 'pause') resume();
});

muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  renderMute();
});

resetBtn.addEventListener('click', () => {
  unlock();
  begin();
});

document.querySelectorAll('.pad button').forEach((button) => {
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    unlock();
    turn(button.dataset.dir);
  });
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM') {
    event.preventDefault();
    unlock();
    setMuted(!isMuted());
    renderMute();
    return;
  }
  if (event.code === 'KeyR') {
    event.preventDefault();
    unlock();
    begin();
    return;
  }
  if (event.code === 'KeyP' || event.code === 'Space') {
    event.preventDefault();
    unlock();
    if (mode === 'play') pause();
    else if (mode === 'pause') resume();
    else if (mode === 'dying') finishDeath();
    else begin();
    return;
  }
  const dir = KEYS[event.code];
  if (!dir) return;
  event.preventDefault();
  unlock();
  if (event.repeat && (state.pending === dir || queued === dir)) return;
  turn(dir);
});

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  pointer = { x: event.clientX, y: event.clientY };
});

canvas.addEventListener('pointerup', (event) => {
  if (!pointer) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  pointer = null;
  if (Math.hypot(dx, dy) < 22) return;
  unlock();
  if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 'right' : 'left');
  else turn(dy > 0 ? 'down' : 'up');
});

canvas.addEventListener('pointercancel', () => {
  pointer = null;
});

canvas.addEventListener('contextmenu', (event) => event.preventDefault());

bestEl.textContent = String(best);
renderHud(false);
renderMute();
renderVeil();
requestAnimationFrame(frame);
