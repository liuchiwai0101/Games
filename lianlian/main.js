import { SYMBOLS, connected, createBoard, hasMove, hint, reshuffle, route, take } from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const GLAZES = [
  { ink: '#c4841a', glow: '#ffd27a' },
  { ink: '#5c6d86', glow: '#e8eef8' },
  { ink: '#3e8f5a', glow: '#9ee0b4' },
  { ink: '#2d7eae', glow: '#9ad4f5' },
  { ink: '#d04532', glow: '#ffb0a4' },
  { ink: '#2f8a48', glow: '#a6e7b8' },
  { ink: '#b8860b', glow: '#ffe08a' },
  { ink: '#a06a3a', glow: '#f0c49a' },
  { ink: '#1f8a96', glow: '#9ee7ef' },
  { ink: '#7a62b5', glow: '#d7c8ff' },
  { ink: '#c49612', glow: '#ffe9a0' },
  { ink: '#3d6ec4', glow: '#b9d2ff' },
];

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;
const BEST_KEY = 'lianlian-best-ms';

const grid = document.querySelector('#grid');
const tray = document.querySelector('#tray');
const thread = document.querySelector('#thread');
const silkPaths = [...thread.querySelectorAll('path')];
const fx = document.querySelector('#fx');
const fxCtx = fx.getContext('2d');
const bannerEl = document.querySelector('#banner');
const statusEl = document.querySelector('#status');
const veil = document.querySelector('#veil');
const seal = document.querySelector('#seal');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const bestLine = document.querySelector('#bestLine');
const resultTime = document.querySelector('#resultTime');
const resultScore = document.querySelector('#resultScore');
const serveBtn = document.querySelector('#serve');
const pauseBtn = document.querySelector('#pause');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const hintBtn = document.querySelector('#hint');
const mixBtn = document.querySelector('#mix');
const leftEl = document.querySelector('#left');
const timeEl = document.querySelector('#time');
const comboEl = document.querySelector('#combo');
const scoreEl = document.querySelector('#score');
const comboChip = document.querySelector('#comboChip');
const scoreChip = document.querySelector('#scoreChip');
const progress = document.querySelector('#progress');
const progressBar = document.querySelector('#progressBar');

let state = createBoard();
let mode = 'ready';
let paintedMode = '';
let score = 0;
let combo = 0;
let comboUntil = 0;
let reserve = 0;
let totalPairs = 24;
let elapsed = 0;
let startedAt = 0;
let running = false;
let shownTime = '';
let lock = false;
let stuck = false;
let tokenGen = 0;
let hintTimer = 0;
let hintIndex = -1;
let note = '';
let noteUntil = 0;
let lastMs = 0;
let lastRecord = false;
let threadMode = '';
let bannerUntil = 0;
let bannerText = '';
const sparks = [];
const motes = [];

function readBest() {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeBest(ms) {
  try {
    localStorage.setItem(BEST_KEY, String(Math.round(ms)));
  } catch {
    /* private mode */
  }
}

function format(ms, fine) {
  const clamped = Math.max(0, ms);
  const min = Math.floor(clamped / 60000);
  const sec = Math.floor(clamped / 1000) % 60;
  const base = `${min}:${String(sec).padStart(2, '0')}`;
  if (!fine) return base;
  const cs = Math.floor(clamped / 10) % 100;
  return `${base}.${String(cs).padStart(2, '0')}`;
}

function nowMs() {
  return running ? elapsed + (performance.now() - startedAt) : elapsed;
}

function startClock() {
  if (running) return;
  startedAt = performance.now();
  running = true;
}

function stopClock() {
  if (!running) return;
  elapsed += performance.now() - startedAt;
  running = false;
}

function wait(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

function tileAt(index) {
  return grid.querySelector(`[data-index="${index}"]`);
}

function solvableBoard() {
  let next = createBoard();
  for (let i = 0; i < 20 && !hasMove(next); i += 1) next = reshuffle(next);
  return next;
}

function refreshStuck() {
  stuck = mode === 'play' && !state.won && !hasMove(state);
}

function ensureTiles() {
  const count = state.cols * state.rows;
  if (grid.childElementCount === count) return;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tile';
    button.dataset.index = String(i);
    const face = document.createElement('span');
    face.className = 'face';
    button.append(face);
    frag.append(button);
  }
  grid.replaceChildren(frag);
}

function syncTiles() {
  ensureTiles();
  grid.style.gridTemplateColumns = `repeat(${state.cols}, minmax(0, 1fr))`;
  [...grid.children].forEach((button, index) => {
    const value = state.cells[index];
    const face = button.firstElementChild;
    for (let n = 1; n <= 12; n += 1) button.classList.toggle(`t${n}`, value === n);
    button.classList.toggle('gone', !value);
    if (!value) button.classList.remove('linked', 'clearing', 'hinting', 'shake', 'deal', 'on');
    const showOn = state.selected === index && Boolean(value)
      && !button.classList.contains('linked')
      && !button.classList.contains('clearing');
    button.classList.toggle('on', showOn);
    button.disabled = !value;
    button.tabIndex = value ? 0 : -1;
    const symbol = value ? SYMBOLS[value - 1] : '';
    if (face.textContent !== symbol) face.textContent = symbol;
    if (value) {
      button.style.setProperty('--glaze', GLAZES[value - 1].ink);
      button.style.setProperty('--glow', GLAZES[value - 1].glow);
    } else {
      button.style.removeProperty('--glaze');
      button.style.removeProperty('--glow');
    }
    const col = (index % state.cols) + 1;
    const row = Math.floor(index / state.cols) + 1;
    button.setAttribute('aria-label', value ? `${symbol}，第${row}行第${col}列` : '空位');
    button.setAttribute('aria-pressed', showOn ? 'true' : 'false');
  });
}

function playDeal() {
  if (reduce) return;
  [...grid.children].forEach((button, index) => {
    if (!state.cells[index]) return;
    button.style.setProperty('--d', `${index * 12}ms`);
    button.classList.add('deal');
  });
  window.setTimeout(() => {
    grid.querySelectorAll('.deal').forEach((el) => el.classList.remove('deal'));
  }, state.cols * state.rows * 12 + 520);
}

function paintHud() {
  const left = Math.max(0, state.cells.filter(Boolean).length / 2 - reserve);
  leftEl.textContent = String(left);
  scoreEl.textContent = String(score);
  comboEl.textContent = String(combo);
  comboChip.classList.toggle('hot', combo >= 2);
  const cleared = Math.max(0, totalPairs - left);
  progress.setAttribute('aria-valuemax', String(totalPairs));
  progress.setAttribute('aria-valuenow', String(cleared));
  progress.setAttribute('aria-label', `已連 ${cleared} 對，共 ${totalPairs} 對`);
  progressBar.style.width = `${totalPairs ? (cleared / totalPairs) * 100 : 0}%`;
}

function statusText() {
  if (mode === 'ready') return '點開始。兩枚相同的牌，連線最多轉兩個彎。';
  if (mode === 'pause') return '暫停中';
  if (mode === 'won') return '清完了。';
  if (stuck) return '沒有路了。按重排。';
  if (state.selected >= 0 && state.cells[state.selected]) {
    return `已選「${SYMBOLS[state.cells[state.selected] - 1]}」。再點一枚相同的。`;
  }
  return '點兩枚相同的牌。';
}

function paintStatus() {
  const active = note && performance.now() < noteUntil;
  const text = active ? note : statusText();
  if (statusEl.textContent !== text) statusEl.textContent = text;
  statusEl.classList.toggle('good', Boolean(active && note.startsWith('連')));
  mixBtn.classList.toggle('hot', stuck && mode === 'play' && !lock);
}

function say(text, ms = 900) {
  note = text;
  noteUntil = performance.now() + ms;
  paintStatus();
}

function flashBanner(text, ms = 900, alert = false) {
  bannerText = text;
  bannerUntil = performance.now() + ms;
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('alert', alert);
}

function paintBanner() {
  if (stuck && mode === 'play') {
    bannerEl.hidden = false;
    bannerEl.textContent = '沒有路了';
    bannerEl.classList.add('alert');
    return;
  }
  if (!bannerText || performance.now() > bannerUntil) {
    bannerEl.hidden = true;
    bannerText = '';
    bannerEl.classList.remove('alert');
    return;
  }
  bannerEl.hidden = false;
  bannerEl.textContent = bannerText;
}

function bump(el) {
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.textContent = muted ? '靜音' : '聲音';
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function renderChrome() {
  const open = mode !== 'play';
  veil.hidden = !open;
  veil.classList.toggle('won', mode === 'won');
  veil.classList.toggle('pause', mode === 'pause');
  seal.hidden = mode !== 'won';
  const best = readBest();
  bestLine.textContent = best ? `最佳 ${format(best, true)}` : '還沒有紀錄';
  resultTime.hidden = mode !== 'won';
  resultScore.hidden = mode !== 'won';
  if (mode === 'won') {
    resultTime.querySelector('strong').textContent = format(lastMs, true);
    resultScore.querySelector('strong').textContent = String(score);
    kicker.textContent = lastRecord ? '新紀錄' : '清盤';
    veilTitle.textContent = '成了';
    veilCopy.textContent = '這一盤的牌都連完了。';
    serveBtn.textContent = '再來一局';
    veilHint.textContent = coarse ? '點再來一局，或按重開' : 'R 重開　M 靜音';
  } else if (mode === 'pause') {
    kicker.textContent = '暫停';
    veilTitle.textContent = '先停一下';
    veilCopy.textContent = '時間停著。回來再接著連。';
    serveBtn.textContent = '繼續';
    veilHint.textContent = coarse ? '點繼續' : 'P 或 Esc 繼續';
  } else {
    kicker.textContent = '開局';
    veilTitle.textContent = '連連看';
    veilCopy.textContent = '點兩枚相同的牌。連線最多轉兩個彎，空位和盤外都能走。';
    serveBtn.textContent = '開始';
    veilHint.textContent = coarse ? '點兩枚相同的牌' : '方向鍵選擇，Enter 確認';
  }
  pauseBtn.textContent = mode === 'pause' ? '繼續' : '暫停';
  pauseBtn.disabled = mode === 'ready' || mode === 'won' || lock;
  pauseBtn.setAttribute('aria-pressed', mode === 'pause' ? 'true' : 'false');
  hintBtn.disabled = mode !== 'play' || lock || stuck;
  mixBtn.disabled = mode !== 'play' || lock;
  if (open && mode !== paintedMode) {
    const card = veil.querySelector('.card');
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    serveBtn.focus({ preventScroll: true });
  }
  paintedMode = mode;
  paintHud();
  paintStatus();
  paintBanner();
}

function fitSurface() {
  const w = Math.max(1, tray.clientWidth);
  const h = Math.max(1, tray.clientHeight);
  thread.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (fx.width !== Math.round(w * dpr) || fx.height !== Math.round(h * dpr)) {
    fx.width = Math.round(w * dpr);
    fx.height = Math.round(h * dpr);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

function measure() {
  const sample = grid.querySelector('.tile');
  if (!sample || !tray.clientWidth) return null;
  const style = getComputedStyle(grid);
  return {
    tw: sample.offsetWidth,
    th: sample.offsetHeight,
    gapX: parseFloat(style.columnGap) || 0,
    gapY: parseFloat(style.rowGap) || 0,
    gutterX: grid.offsetLeft,
    gutterY: grid.offsetTop,
    width: tray.clientWidth,
    height: tray.clientHeight,
  };
}

function anchor(point, metric) {
  const axis = (index, count, gutter, size, gap, total) => {
    if (index <= 0) return gutter / 2;
    if (index >= count + 1) return total - gutter / 2;
    return gutter + (index - 1) * (size + gap) + size / 2;
  };
  return {
    x: axis(point.x, state.cols, metric.gutterX, metric.tw, metric.gapX, metric.width),
    y: axis(point.y, state.rows, metric.gutterY, metric.th, metric.gapY, metric.height),
  };
}

function showThread(points, kind, animate = true) {
  fitSurface();
  const metric = measure();
  if (!metric) return [];
  threadMode = kind;
  const pixels = points.map((point) => anchor(point, metric));
  const d = pixels.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  thread.classList.toggle('hint', kind === 'hint');
  thread.classList.add('show');
  const draw = animate && kind !== 'hint' && !reduce;
  silkPaths.forEach((path) => {
    path.setAttribute('d', d);
    if (!draw) {
      path.style.transition = 'none';
      path.style.strokeDasharray = kind === 'hint' ? '8 9' : 'none';
      path.style.strokeDashoffset = '0';
      return;
    }
    const len = path.getTotalLength();
    path.style.transition = 'none';
    path.style.strokeDasharray = `${len}`;
    path.style.strokeDashoffset = `${len}`;
  });
  if (draw) {
    thread.getBoundingClientRect();
    silkPaths.forEach((path) => {
      path.style.transition = 'stroke-dashoffset .32s cubic-bezier(.16,.84,.32,1)';
      path.style.strokeDashoffset = '0';
    });
  }
  return pixels;
}

function clearThread() {
  threadMode = '';
  thread.classList.remove('show', 'hint');
}

function burst(x, y, color, count = 14) {
  const n = reduce ? 4 : count;
  for (let i = 0; i < n; i += 1) {
    const angle = (Math.PI * 2 * i) / n + Math.random() * 0.5;
    const speed = 60 + Math.random() * 150;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 36,
      g: 260 + Math.random() * 140,
      life: 0.42 + Math.random() * 0.28,
      age: 0,
      size: 1.6 + Math.random() * 2.4,
      color,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 8,
      kind: i % 3 === 0 ? 'shard' : 'spark',
    });
  }
}

function floater(x, y, text) {
  const el = document.createElement('span');
  el.className = 'floater';
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  tray.append(el);
  window.setTimeout(() => el.remove(), 760);
}

function clearFloaters() {
  tray.querySelectorAll('.floater').forEach((el) => el.remove());
}

function spawnMotes() {
  if (reduce) return;
  const w = tray.clientWidth || 320;
  const h = tray.clientHeight || 240;
  for (let i = 0; i < 14; i += 1) {
    motes.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: -8 + Math.random() * 16,
      vy: -14 + Math.random() * 8,
      r: 0.7 + Math.random() * 1.2,
      a: 0.12 + Math.random() * 0.2,
    });
  }
}

function drawFx(dt) {
  const w = tray.clientWidth;
  const h = tray.clientHeight;
  fxCtx.clearRect(0, 0, w, h);
  for (const mote of motes) {
    mote.x += mote.vx * dt;
    mote.y += mote.vy * dt;
    if (mote.x < 0) mote.x = w;
    if (mote.x > w) mote.x = 0;
    if (mote.y < 0) mote.y = h;
    if (mote.y > h) mote.y = 0;
    fxCtx.globalAlpha = mote.a;
    fxCtx.fillStyle = '#f0d48a';
    fxCtx.beginPath();
    fxCtx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
    fxCtx.fill();
  }
  for (let i = sparks.length - 1; i >= 0; i -= 1) {
    const spark = sparks[i];
    spark.age += dt;
    if (spark.age >= spark.life) {
      sparks.splice(i, 1);
      continue;
    }
    spark.vy += spark.g * dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.rot += spark.vr * dt;
    const fade = 1 - spark.age / spark.life;
    fxCtx.save();
    fxCtx.translate(spark.x, spark.y);
    fxCtx.rotate(spark.rot);
    fxCtx.globalAlpha = Math.max(0, fade);
    fxCtx.fillStyle = spark.color;
    if (spark.kind === 'shard') fxCtx.fillRect(-spark.size, -spark.size * 0.4, spark.size * 2, spark.size * 0.85);
    else {
      fxCtx.beginPath();
      fxCtx.arc(0, 0, spark.size * 0.55, 0, Math.PI * 2);
      fxCtx.fill();
    }
    fxCtx.restore();
  }
  fxCtx.globalAlpha = 1;
}

function shake(index) {
  const button = tileAt(index);
  if (!button) return;
  button.classList.remove('shake');
  void button.offsetWidth;
  button.classList.add('shake');
}

function clearHintVisual() {
  window.clearTimeout(hintTimer);
  if (hintIndex >= 0) tileAt(hintIndex)?.classList.remove('hinting');
  hintIndex = -1;
  if (threadMode === 'hint') clearThread();
}

function award() {
  const now = performance.now();
  combo = combo > 0 && now <= comboUntil ? combo + 1 : 1;
  comboUntil = now + 2600;
  const points = 100 + (combo - 1) * 60;
  score += points;
  return points;
}

async function resolveMatch(a, b, points) {
  const token = ++tokenGen;
  lock = true;
  renderChrome();
  const pixels = showThread(points, 'live');
  tileAt(a)?.classList.add('linked');
  tileAt(b)?.classList.add('linked');
  const gained = award();
  reserve = 1;
  paintHud();
  bump(scoreChip);
  say(combo > 1 ? `連擊 ×${combo}` : '連上了。', 800);
  if (combo > 1) flashBanner(`連擊 ×${combo}`);
  play('match', combo);
  const glaze = GLAZES[(state.cells[a] || 1) - 1];
  pixels.forEach((point, index) => {
    if (index === 0 || index === pixels.length - 1 || index === Math.floor(pixels.length / 2)) {
      burst(point.x, point.y, glaze.glow, 12);
    }
  });
  const mid = pixels[Math.floor(pixels.length / 2)] || pixels[0];
  if (mid) floater(mid.x, mid.y, `+${gained}`);
  if (!reduce) {
    tray.classList.remove('hit');
    void tray.offsetWidth;
    tray.classList.add('hit');
  }
  await wait(reduce ? 70 : 420);
  if (token !== tokenGen) return;
  tileAt(a)?.classList.add('clearing');
  tileAt(b)?.classList.add('clearing');
  await wait(reduce ? 40 : 360);
  if (token !== tokenGen) return;
  const next = take(state, a, b);
  reserve = 0;
  if (next === state) {
    lock = false;
    clearThread();
    syncTiles();
    renderChrome();
    return;
  }
  state = next;
  clearThread();
  syncTiles();
  paintHud();
  lock = false;
  if (state.won) finish();
  else {
    refreshStuck();
    renderChrome();
  }
}

function choose(index) {
  if (mode !== 'play' || lock || !state.cells[index]) return;
  unlock();
  clearHintVisual();
  const selected = state.selected;
  if (selected === index) {
    state = { ...state, selected: -1 };
    syncTiles();
    paintStatus();
    return;
  }
  if (selected < 0 || state.cells[selected] !== state.cells[index]) {
    state = { ...state, selected: index };
    syncTiles();
    play('select');
    paintStatus();
    return;
  }
  const points = route(state, selected, index);
  if (!connected(state, selected, index) || !points) {
    shake(selected);
    shake(index);
    state = { ...state, selected: index };
    syncTiles();
    play('miss');
    say('這兩枚中間沒有路。');
    return;
  }
  void resolveMatch(selected, index, points);
}

function showHint() {
  if (mode !== 'play' || lock || state.won || stuck) return;
  const pair = hint(state);
  if (!pair) {
    refreshStuck();
    say('沒有路了。按重排。');
    renderChrome();
    return;
  }
  unlock();
  clearHintVisual();
  state = { ...state, selected: pair[0] };
  syncTiles();
  const points = route(state, pair[0], pair[1]);
  if (points) showThread(points, 'hint');
  hintIndex = pair[1];
  tileAt(pair[1])?.classList.add('hinting');
  play('hint');
  say(`試試這兩枚「${SYMBOLS[state.cells[pair[0]] - 1]}」。`, 1600);
  hintTimer = window.setTimeout(clearHintVisual, 1600);
}

function applyMix() {
  let next = { ...state, selected: -1 };
  for (let i = 0; i < 16; i += 1) {
    next = reshuffle(next);
    if (hasMove(next)) break;
  }
  state = next;
  combo = 0;
  syncTiles();
  refreshStuck();
  paintHud();
}

function mix() {
  if (mode !== 'play' || lock || state.won) return;
  unlock();
  clearHintVisual();
  play('shuffle');
  if (reduce) {
    applyMix();
    say('重排好了。');
    renderChrome();
    return;
  }
  const token = ++tokenGen;
  lock = true;
  state = { ...state, selected: -1 };
  syncTiles();
  grid.classList.add('mixing');
  renderChrome();
  window.setTimeout(() => {
    if (token !== tokenGen) return;
    applyMix();
  }, 200);
  window.setTimeout(() => {
    if (token !== tokenGen) return;
    grid.classList.remove('mixing');
    lock = false;
    say('重排好了。');
    renderChrome();
  }, 460);
}

function finish() {
  lastMs = nowMs();
  stopClock();
  const best = readBest();
  lastRecord = !best || lastMs < best;
  if (lastRecord) writeBest(lastMs);
  mode = 'won';
  stuck = false;
  lock = false;
  play('win');
  const colors = ['#f0d48a', '#7ddec4', '#fff8ea', '#9eb6ff'];
  for (let i = 0; i < 5; i += 1) {
    window.setTimeout(() => {
      if (mode !== 'won') return;
      burst(tray.clientWidth * (0.2 + Math.random() * 0.6), tray.clientHeight * (0.25 + Math.random() * 0.5), colors[i % colors.length], 18);
    }, i * 90);
  }
  renderChrome();
}

function dealNew(nextMode) {
  tokenGen += 1;
  lock = false;
  combo = 0;
  score = 0;
  reserve = 0;
  elapsed = 0;
  running = false;
  shownTime = '';
  note = '';
  stuck = false;
  grid.classList.remove('mixing');
  grid.querySelectorAll('.tile').forEach((button) => {
    button.classList.remove('linked', 'clearing', 'hinting', 'shake', 'deal', 'on');
  });
  clearThread();
  clearFloaters();
  sparks.length = 0;
  state = solvableBoard();
  totalPairs = state.cells.filter(Boolean).length / 2;
  mode = nextMode;
  if (mode === 'play') startClock();
  syncTiles();
  playDeal();
  fitSurface();
  refreshStuck();
  renderChrome();
  timeEl.textContent = '0:00';
}

function begin() {
  unlock();
  if (mode === 'won') {
    dealNew('play');
    play('start');
    return;
  }
  if (mode === 'ready' || mode === 'pause') {
    mode = 'play';
    startClock();
    play('start');
    renderChrome();
  }
}

function reset() {
  dealNew('ready');
}

function togglePause() {
  if (lock) return;
  if (mode === 'play') {
    stopClock();
    mode = 'pause';
    renderChrome();
    return;
  }
  if (mode === 'pause') begin();
}

function toggleMute() {
  setMuted(!isMuted());
  renderMute();
  if (!isMuted()) unlock();
}

function stepCursor(dc, dr) {
  const buttons = [...grid.children];
  let index = buttons.indexOf(document.activeElement);
  if (index < 0) index = state.selected >= 0 ? state.selected : buttons.findIndex((button) => !button.disabled);
  if (index < 0) return;
  let col = index % state.cols;
  let row = Math.floor(index / state.cols);
  while (true) {
    const nextCol = col + dc;
    const nextRow = row + dr;
    if (nextCol < 0 || nextRow < 0 || nextCol >= state.cols || nextRow >= state.rows) {
      buttons[index].focus({ preventScroll: true });
      return;
    }
    col = nextCol;
    row = nextRow;
    const next = row * state.cols + col;
    if (!buttons[next].disabled) {
      buttons[next].focus({ preventScroll: true });
      return;
    }
  }
}

grid.addEventListener('click', (event) => {
  const button = event.target.closest('.tile');
  if (!button) return;
  choose(Number(button.dataset.index));
});

serveBtn.addEventListener('click', begin);
pauseBtn.addEventListener('click', togglePause);
muteBtn.addEventListener('click', toggleMute);
resetBtn.addEventListener('click', reset);
hintBtn.addEventListener('click', showHint);
mixBtn.addEventListener('click', mix);

window.addEventListener('pointerdown', () => unlock(), { passive: true });

document.addEventListener('keydown', (event) => {
  const key = event.key;
  if (event.repeat && !key.startsWith('Arrow')) return;
  if (key === 'm' || key === 'M') {
    event.preventDefault();
    toggleMute();
    return;
  }
  if (key === 'r' || key === 'R') {
    event.preventDefault();
    reset();
    return;
  }
  if (mode !== 'play') {
    if ((key === 'Enter' || key === ' ') && !event.target.closest('button, a')) {
      event.preventDefault();
      begin();
    }
    if (key === 'Escape' && mode === 'pause') begin();
    if ((key === 'p' || key === 'P') && mode === 'pause') togglePause();
    return;
  }
  if (key === 'ArrowLeft') { event.preventDefault(); stepCursor(-1, 0); return; }
  if (key === 'ArrowRight') { event.preventDefault(); stepCursor(1, 0); return; }
  if (key === 'ArrowUp') { event.preventDefault(); stepCursor(0, -1); return; }
  if (key === 'ArrowDown') { event.preventDefault(); stepCursor(0, 1); return; }
  if (key === 'h' || key === 'H') { event.preventDefault(); showHint(); return; }
  if (key === 's' || key === 'S') { event.preventDefault(); mix(); return; }
  if (key === 'p' || key === 'P') { event.preventDefault(); togglePause(); return; }
  if (key === 'Escape') {
    event.preventDefault();
    if (state.selected >= 0) {
      state = { ...state, selected: -1 };
      clearHintVisual();
      syncTiles();
      paintStatus();
      return;
    }
    togglePause();
  }
});

new ResizeObserver(() => {
  fitSurface();
}).observe(tray);

let lastFrame = 0;

function frame(now) {
  const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 1 / 60;
  lastFrame = now;
  if (running) {
    const text = format(nowMs(), false);
    if (text !== shownTime) {
      shownTime = text;
      timeEl.textContent = text;
    }
  }
  if (note && now > noteUntil) {
    note = '';
    paintStatus();
  }
  if (combo && mode === 'play' && now > comboUntil) {
    combo = 0;
    paintHud();
  }
  paintBanner();
  drawFx(dt);
  requestAnimationFrame(frame);
}

dealNew('ready');
renderMute();
spawnMotes();
requestAnimationFrame(frame);
