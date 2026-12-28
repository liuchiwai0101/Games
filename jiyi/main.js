import {
  LEVELS,
  MOTIFS,
  boardShape,
  canFlip,
  createGame,
  flip,
  hideOpen,
  hintPair,
  peekAll,
  scoreFor,
} from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const BEST_KEY = 'jiyi-best';

const grid = document.querySelector('#grid');
const tray = document.querySelector('#tray');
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
const peekBtn = document.querySelector('#peek');
const foundEl = document.querySelector('#found');
const timeEl = document.querySelector('#time');
const comboEl = document.querySelector('#combo');
const scoreEl = document.querySelector('#score');
const comboChip = document.querySelector('#comboChip');
const scoreChip = document.querySelector('#scoreChip');
const progress = document.querySelector('#progress');
const progressBar = document.querySelector('#progressBar');
const levelButtons = [...document.querySelectorAll('.level')];
let pausedFrom = '';

let levelId = 'mid';
let state = dealState(levelId);
let mode = 'ready';
let score = 0;
let elapsed = 0;
let startedAt = 0;
let running = false;
let shownTime = '';
let lock = false;
let token = 0;
let focusIndex = 0;
let peekUsed = false;
let lastMs = 0;
let lastRecord = false;
let bannerUntil = 0;
let bannerText = '';
const sparks = [];

function readBest() {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function dealState(id = levelId) {
  const game = createGame(id);
  const shape = boardShape(game.level, window.innerWidth, window.innerHeight);
  game.cols = shape.cols;
  game.rows = shape.rows;
  return game;
}

function writeBest(id, ms) {
  try {
    const raw = readBest();
    raw[id] = Math.floor(ms);
    localStorage.setItem(BEST_KEY, JSON.stringify(raw));
  } catch {
    /* private mode */
  }
}

function bestFor(id) {
  const value = Number(readBest()[id]);
  return Number.isFinite(value) && value > 0 ? value : 0;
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
  return new Promise((resolve) => {
    window.setTimeout(resolve, reduce ? Math.min(ms, 80) : ms);
  });
}

function resizeFx() {
  const box = tray.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  fx.width = Math.max(1, Math.round(box.width * dpr));
  fx.height = Math.max(1, Math.round(box.height * dpr));
  fx.style.width = `${box.width}px`;
  fx.style.height = `${box.height}px`;
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function fitBoard() {
  const stage = document.querySelector('.stage');
  const bezel = document.querySelector('.bezel');
  bezel.style.width = '100%';
  const pad = getComputedStyle(stage);
  const availH = stage.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
  const availW = stage.clientWidth;
  if (!availH || !availW) return;
  const narrow = window.innerWidth <= 420;
  const gap = narrow ? 5 : 8;
  const chrome = narrow ? 28 : 44;
  const cols = state.cols;
  const rows = state.rows;
  const maxCardH = (availH - chrome - gap * (rows - 1)) / rows;
  const cardW = (availW - chrome - gap * (cols - 1)) / cols;
  const cardH = cardW * (4 / 3);
  if (cardH > maxCardH && maxCardH > 24) {
    const nextW = chrome + cols * (maxCardH * 3 / 4) + gap * (cols - 1);
    bezel.style.width = `${Math.max(160, Math.floor(nextW))}px`;
  }
  resizeFx();
}

function burstAt(index, color) {
  const tile = grid.children[index];
  if (!tile) return;
  const trayBox = tray.getBoundingClientRect();
  const box = tile.getBoundingClientRect();
  const x = box.left - trayBox.left + box.width / 2;
  const y = box.top - trayBox.top + box.height / 2;
  for (let i = 0; i < 16; i += 1) {
    const angle = (Math.PI * 2 * i) / 16 + Math.random() * 0.3;
    const speed = 1.4 + Math.random() * 2.4;
    sparks.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.6,
      life: 1,
      color,
    });
  }
}

function floater(index, text) {
  const tile = grid.children[index];
  if (!tile) return;
  const trayBox = tray.getBoundingClientRect();
  const box = tile.getBoundingClientRect();
  const node = document.createElement('span');
  node.className = 'floater';
  node.textContent = text;
  node.style.left = `${box.left - trayBox.left + box.width / 2}px`;
  node.style.top = `${box.top - trayBox.top + box.height / 2}px`;
  tray.appendChild(node);
  window.setTimeout(() => node.remove(), 740);
}

function showBanner(text, alert) {
  bannerText = text;
  bannerUntil = performance.now() + 900;
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('alert', Boolean(alert));
}

function paintMute() {
  const muted = isMuted();
  muteBtn.textContent = muted ? '靜音' : '聲音';
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
  muteBtn.classList.toggle('is-muted', muted);
}

function paintLevels() {
  levelButtons.forEach((button) => {
    button.classList.toggle('on', button.dataset.level === levelId);
  });
}

function paintHud() {
  foundEl.textContent = `${state.found}/${state.pairs}`;
  comboEl.textContent = String(state.combo);
  scoreEl.textContent = String(score);
  comboChip.classList.toggle('hot', state.combo >= 2);
  const ratio = state.pairs ? state.found / state.pairs : 0;
  progressBar.style.width = `${Math.round(ratio * 100)}%`;
  progress.setAttribute('aria-valuemax', String(state.pairs));
  progress.setAttribute('aria-valuenow', String(state.found));
  progress.setAttribute('aria-label', `已成 ${state.found} 對，共 ${state.pairs} 對`);
  const clock = format(nowMs());
  if (clock !== shownTime) {
    shownTime = clock;
    timeEl.textContent = clock;
  }
}

function cardLabel(card) {
  if (card.matched || card.faceUp) return MOTIFS[card.motif].name;
  return '未翻開的牌';
}

function paintGrid(deal) {
  grid.style.gridTemplateColumns = `repeat(${state.cols}, minmax(0, 1fr))`;
  grid.replaceChildren();
  state.cards.forEach((card, index) => {
    const motif = MOTIFS[card.motif];
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tile';
    tile.dataset.index = String(index);
    tile.setAttribute('aria-label', cardLabel(card));
    tile.style.setProperty('--ink-motif', motif.ink);
    tile.style.setProperty('--glow', motif.glow);
    if (deal) {
      tile.classList.add('deal');
      tile.style.setProperty('--d', `${index * 28}ms`);
    }
    if (card.faceUp || card.matched) tile.classList.add('up');
    if (card.matched) tile.classList.add('matched');
    if (index === focusIndex) tile.classList.add('focus');
    tile.innerHTML = `<span class="inner"><span class="back" aria-hidden="true"></span><span class="face">${motif.glyph}</span></span>`;
    grid.appendChild(tile);
  });
  fitBoard();
}

function syncTiles() {
  [...grid.children].forEach((tile, index) => {
    const card = state.cards[index];
    tile.classList.toggle('up', card.faceUp || card.matched);
    tile.classList.toggle('matched', card.matched);
    tile.classList.toggle('peek', mode === 'peek' && card.faceUp);
    tile.classList.toggle('focus', index === focusIndex && mode === 'play');
    tile.setAttribute('aria-label', cardLabel(card));
    tile.disabled = mode !== 'play' || lock || card.matched;
  });
}

function setStatus(text, good) {
  statusEl.textContent = text;
  statusEl.classList.toggle('good', Boolean(good));
}

function showVeil(kind) {
  veil.hidden = false;
  veil.classList.toggle('pause', kind === 'pause');
  veil.classList.toggle('won', kind === 'won');
  tray.classList.toggle('covered', kind === 'pause');
  seal.hidden = kind !== 'won';
  resultTime.hidden = kind !== 'won';
  resultScore.hidden = kind !== 'won';
  const card = veil.querySelector('.card');
  card.classList.remove('in');
  void card.offsetWidth;
  card.classList.add('in');
  if (kind === 'ready') {
    kicker.textContent = '開匣';
    veilTitle.textContent = '記憶翻牌';
    veilCopy.textContent = '翻開兩張牌。相同的留下，不同的蓋回去。全部成對就過關。';
    serveBtn.textContent = '開始';
    veilHint.textContent = '方向鍵選擇，Enter 翻牌';
  } else if (kind === 'pause') {
    kicker.textContent = '歇一會兒';
    veilTitle.textContent = '暫停';
    veilCopy.textContent = '牌面先蓋著。繼續之後再翻。';
    serveBtn.textContent = '繼續';
    veilHint.textContent = 'P 繼續';
  } else if (kind === 'won') {
    kicker.textContent = lastRecord ? '新紀錄' : '收齊';
    veilTitle.textContent = '全部成對';
    resultTime.querySelector('strong').textContent = format(lastMs, true);
    resultScore.querySelector('strong').textContent = String(score);
    veilCopy.textContent = `${LEVELS[levelId].name}　${state.moves} 手`;
    serveBtn.textContent = '再來一局';
    veilHint.textContent = 'R 重開';
  }
  const best = bestFor(levelId);
  bestLine.textContent = best ? `最佳 ${format(best, true)}` : '還沒有紀錄';
}

function hideVeil() {
  veil.hidden = true;
  veil.classList.remove('pause', 'won');
  tray.classList.remove('covered');
}

async function beginPeek() {
  const my = token;
  mode = 'peek';
  lock = true;
  state = peekAll(state, true);
  syncTiles();
  play('peek');
  setStatus('先記一記。牌會蓋回去。');
  await wait(LEVELS[levelId].peek);
  if (my !== token) return;
  state = peekAll(state, false);
  syncTiles();
  mode = 'play';
  lock = false;
  startClock();
  setStatus('翻開兩張牌。相同的留下。');
  syncTiles();
}

async function startGame() {
  unlock();
  token += 1;
  score = 0;
  elapsed = 0;
  running = false;
  shownTime = '';
  peekUsed = false;
  lastRecord = false;
  focusIndex = 0;
  state = dealState(levelId);
  hideVeil();
  mode = 'deal';
  lock = true;
  paintGrid(true);
  window.setTimeout(() => {
    [...grid.children].forEach((tile) => tile.classList.remove('deal'));
  }, reduce ? 90 : 520 + state.cards.length * 28);
  paintHud();
  play('deal');
  pauseBtn.disabled = false;
  hintBtn.disabled = false;
  peekBtn.disabled = false;
  const my = token;
  await wait(reduce ? 80 : 420);
  if (my !== token) return;
  await beginPeek();
}

function pauseGame() {
  if (mode !== 'play' && mode !== 'peek') return;
  stopClock();
  pausedFrom = mode;
  mode = 'pause';
  lock = true;
  pauseBtn.setAttribute('aria-pressed', 'true');
  showVeil('pause');
}

function resumeGame() {
  if (mode !== 'pause') return;
  hideVeil();
  pauseBtn.setAttribute('aria-pressed', 'false');
  if (pausedFrom === 'peek') {
    pausedFrom = '';
    beginPeek();
    return;
  }
  pausedFrom = '';
  mode = 'play';
  lock = state.open.length >= 2;
  startClock();
  setStatus('翻開兩張牌。相同的留下。');
  syncTiles();
}

function finishWin() {
  stopClock();
  lastMs = nowMs();
  const best = bestFor(levelId);
  lastRecord = !best || lastMs < best;
  if (lastRecord) writeBest(levelId, lastMs);
  mode = 'won';
  lock = true;
  play('win');
  showBanner('收齊');
  showVeil('won');
  paintHud();
}

async function resolveTurn(result) {
  const my = token;
  if (result.event === 'open') {
    play('flip');
    setStatus('再翻一張。');
    syncTiles();
    paintHud();
    return;
  }
  if (result.event === 'blocked') {
    play('invalid');
    return;
  }
  lock = true;
  syncTiles();
  paintHud();
  play('flip');
  await wait(280);
  if (my !== token) return;
  if (result.event === 'match' || result.event === 'win') {
    const gained = scoreFor(state.combo);
    score += gained;
    play('match', state.combo);
    result.pair.forEach((index) => {
      const tile = grid.children[index];
      if (tile) tile.classList.add('matchpop');
      burstAt(index, MOTIFS[state.cards[index].motif].glow);
    });
    floater(result.pair[1], `+${gained}`);
    scoreChip.classList.remove('pop');
    void scoreChip.offsetWidth;
    scoreChip.classList.add('pop');
    comboChip.classList.remove('pop');
    void comboChip.offsetWidth;
    comboChip.classList.add('pop');
    tray.classList.remove('hit');
    void tray.offsetWidth;
    tray.classList.add('hit');
    showBanner(state.combo >= 2 ? `連對 ${state.combo}` : '成對');
    setStatus(state.combo >= 2 ? `連對 ${state.combo}。繼續找下一對。` : '成對了。繼續找下一對。', true);
    paintHud();
    await wait(360);
    if (my !== token) return;
    if (result.event === 'win') {
      finishWin();
      return;
    }
    lock = false;
    syncTiles();
    setStatus('翻開兩張牌。相同的留下。');
    return;
  }
  play('miss');
  result.pair.forEach((index) => {
    const tile = grid.children[index];
    if (tile) tile.classList.add('miss');
  });
  showBanner('不同', true);
  setStatus('這兩張不同，蓋回去。');
  await wait(720);
  if (my !== token) return;
  state = hideOpen(state);
  lock = false;
  syncTiles();
  setStatus('翻開兩張牌。相同的留下。');
}

function tryFlip(index) {
  if (mode !== 'play' || lock) return;
  if (!canFlip(state, index)) {
    play('invalid');
    return;
  }
  startClock();
  focusIndex = index;
  const result = flip(state, index);
  state = result.state;
  resolveTurn(result);
}

async function useHint() {
  if (mode !== 'play' || lock) return;
  const pair = hintPair(state);
  if (!pair) return;
  const my = token;
  lock = true;
  play('hint');
  pair.forEach((index) => {
    const tile = grid.children[index];
    if (tile) tile.classList.add('hinting', 'up');
  });
  setStatus('提示：這兩張是一對。');
  await wait(900);
  if (my !== token) return;
  pair.forEach((index) => {
    const tile = grid.children[index];
    if (tile) {
      tile.classList.remove('hinting');
      if (!state.cards[index].faceUp && !state.cards[index].matched) tile.classList.remove('up');
    }
  });
  lock = false;
  syncTiles();
  setStatus('翻開兩張牌。相同的留下。');
}

async function usePeek() {
  if (mode !== 'play' || lock || peekUsed) return;
  peekUsed = true;
  peekBtn.disabled = true;
  const my = token;
  lock = true;
  stopClock();
  state = peekAll(state, true);
  mode = 'peek';
  syncTiles();
  play('peek');
  setStatus('再看一眼。');
  await wait(1400);
  if (my !== token) return;
  state = peekAll(state, false);
  mode = 'play';
  lock = false;
  startClock();
  syncTiles();
  setStatus('翻開兩張牌。相同的留下。');
}

function moveFocus(dx, dy) {
  if (mode !== 'play') return;
  const cols = state.cols;
  const rows = state.rows;
  let x = focusIndex % cols;
  let y = Math.floor(focusIndex / cols);
  x = Math.max(0, Math.min(cols - 1, x + dx));
  y = Math.max(0, Math.min(rows - 1, y + dy));
  focusIndex = y * cols + x;
  syncTiles();
}

function tickFx() {
  const box = tray.getBoundingClientRect();
  fxCtx.clearRect(0, 0, box.width, box.height);
  for (let i = sparks.length - 1; i >= 0; i -= 1) {
    const spark = sparks[i];
    spark.x += spark.vx;
    spark.y += spark.vy;
    spark.vy += 0.06;
    spark.life -= 0.028;
    if (spark.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    fxCtx.globalAlpha = Math.max(0, spark.life);
    fxCtx.fillStyle = spark.color;
    fxCtx.beginPath();
    fxCtx.arc(spark.x, spark.y, 2.2, 0, Math.PI * 2);
    fxCtx.fill();
  }
  fxCtx.globalAlpha = 1;
  if (bannerUntil && performance.now() > bannerUntil) {
    bannerEl.hidden = true;
    bannerUntil = 0;
  }
  paintHud();
  requestAnimationFrame(tickFx);
}

grid.addEventListener('click', (event) => {
  const tile = event.target.closest('.tile');
  if (!tile) return;
  tryFlip(Number(tile.dataset.index));
});

levelButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const next = button.dataset.level;
    if (!LEVELS[next] || next === levelId) return;
    levelId = next;
    paintLevels();
    token += 1;
    stopClock();
    mode = 'ready';
    lock = true;
    state = dealState(levelId);
    score = 0;
    elapsed = 0;
    paintGrid(false);
    paintHud();
    showVeil('ready');
    setStatus('點開始。翻開兩張牌，相同的留下。');
  });
});

serveBtn.addEventListener('click', () => {
  if (mode === 'pause') resumeGame();
  else startGame();
});

pauseBtn.addEventListener('click', () => {
  if (mode === 'pause') resumeGame();
  else pauseGame();
});

muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  paintMute();
});

resetBtn.addEventListener('click', () => {
  token += 1;
  stopClock();
  mode = 'ready';
  lock = true;
  score = 0;
  elapsed = 0;
  state = dealState(levelId);
  paintGrid(false);
  paintHud();
  showVeil('ready');
  setStatus('點開始。翻開兩張牌，相同的留下。');
});

hintBtn.addEventListener('click', () => { useHint(); });
peekBtn.addEventListener('click', () => { usePeek(); });

window.addEventListener('keydown', (event) => {
  if (event.key === 'm' || event.key === 'M') {
    unlock();
    setMuted(!isMuted());
    paintMute();
    return;
  }
  if (event.key === 'r' || event.key === 'R') {
    resetBtn.click();
    return;
  }
  if (event.key === 'p' || event.key === 'P') {
    pauseBtn.click();
    return;
  }
  if (event.key === 'h' || event.key === 'H') {
    useHint();
    return;
  }
  if (mode === 'ready' || mode === 'won' || mode === 'pause') {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      serveBtn.click();
    }
    return;
  }
  if (mode !== 'play') return;
  if (event.key === 'ArrowLeft') { event.preventDefault(); moveFocus(-1, 0); }
  else if (event.key === 'ArrowRight') { event.preventDefault(); moveFocus(1, 0); }
  else if (event.key === 'ArrowUp') { event.preventDefault(); moveFocus(0, -1); }
  else if (event.key === 'ArrowDown') { event.preventDefault(); moveFocus(0, 1); }
  else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    tryFlip(focusIndex);
  }
});

window.addEventListener('resize', () => {
  const shape = boardShape(levelId, window.innerWidth, window.innerHeight);
  if (state.cols !== shape.cols || state.rows !== shape.rows) {
    state = { ...state, cols: shape.cols, rows: shape.rows };
    paintGrid(false);
    syncTiles();
    return;
  }
  fitBoard();
});

paintMute();
paintLevels();
paintGrid(false);
paintHud();
showVeil('ready');
fitBoard();
requestAnimationFrame(tickFx);
