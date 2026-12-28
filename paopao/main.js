import {
  CEILING_Y,
  DANGER_Y,
  HEIGHT,
  WIDTH,
  angleFromPointer,
  attachShot,
  clampAngle,
  createGame,
  dropCeiling,
  flightStuck,
  launchShot,
  lowestBottom,
  previewPath,
  ROW_H,
  shouldDrop,
  stepFlight,
  swapBubbles,
} from './game.js';
import { drawFrame } from './draw.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const BEST_KEY = 'paopao-best-v1';

const canvas = document.querySelector('#board');
const ctx = canvas.getContext('2d', { alpha: false });
const veil = document.querySelector('#veil');
const card = document.querySelector('#card');
const seal = document.querySelector('#seal');
const sealText = document.querySelector('#sealText');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const bestLine = document.querySelector('#bestLine');
const resultScore = document.querySelector('#resultScore');
const serveBtn = document.querySelector('#serve');
const pauseBtn = document.querySelector('#pause');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const swapBtn = document.querySelector('#swap');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const levelEl = document.querySelector('#level');
const dropEl = document.querySelector('#drop');
const leftEl = document.querySelector('#left');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const bannerEl = document.querySelector('#banner');
const scoreChip = document.querySelector('#scoreChip');

const dpr = Math.min(2.5, window.devicePixelRatio || 1);
canvas.width = Math.round(WIDTH * dpr);
canvas.height = Math.round(HEIGHT * dpr);

let best = 0;
try {
  best = Number(localStorage.getItem(BEST_KEY) || 0);
} catch {
  best = 0;
}

let game = createGame();
let mode = 'intro';
let angle = -Math.PI / 2;
let shot = null;
let ceilingY = CEILING_Y;
let dropAnim = 0;
let pendingDrop = false;
let resolveWait = 0;
let shake = 0;
let flash = 0;
let bannerUntil = 0;
let last = 0;
let pointer = null;
let ignoreShot = false;
const particles = [];
const floaters = [];
const falling = [];
const popping = [];

function setLive(text) {
  liveEl.textContent = text;
}

function bump(el) {
  el.classList.remove('pop');
  el.offsetWidth;
  el.classList.add('pop');
}

function showBanner(text, hot = false) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('hot', hot);
  bannerUntil = performance.now() + 780;
}

function syncMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.textContent = muted ? '靜音' : '聲音';
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function saveBest() {
  if (game.score <= best) return false;
  best = game.score;
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    /* private mode */
  }
  return true;
}

function hud() {
  scoreEl.textContent = String(game.score);
  bestEl.textContent = String(best);
  levelEl.textContent = String(game.level);
  dropEl.textContent = String(Math.max(0, game.shotsUntilDrop));
  leftEl.textContent = String(game.grid.size);
  pauseBtn.disabled = mode !== 'play' && mode !== 'pause';
  pauseBtn.textContent = mode === 'pause' ? '繼續' : '暫停';
  swapBtn.disabled = mode !== 'play' || Boolean(shot);
}

function veilState() {
  if (mode === 'play' || mode === 'resolve' || mode === 'drop') {
    veil.hidden = true;
    return;
  }
  veil.hidden = false;
  veil.classList.toggle('lost', mode === 'lost');
  veil.classList.toggle('won', mode === 'won');
  veil.classList.toggle('pause', mode === 'pause');
  seal.hidden = mode !== 'lost' && mode !== 'won';
  resultScore.hidden = mode !== 'lost' && mode !== 'won';
  if (mode === 'intro') {
    kicker.textContent = '龍宮';
    veilTitle.textContent = '泡泡龍';
    veilCopy.textContent = '瞄準射出彩泡。三顆同色就破，沒黏住的會掉下來。頂棚會往下壓，彩泡碰到紅線就結束。';
    serveBtn.textContent = '開局';
    veilHint.textContent = '移動瞄準，點一下或空白鍵射出';
    setLive('開局前。瞄準射出，三顆同色就破。');
  } else if (mode === 'pause') {
    kicker.textContent = '暫停';
    veilTitle.textContent = '歇一口氣';
    veilCopy.textContent = '彩泡還停在龍宮裡。';
    serveBtn.textContent = '繼續';
    veilHint.textContent = '空白鍵或 P 繼續';
    setLive('暫停。');
  } else if (mode === 'won') {
    kicker.textContent = '清盤';
    veilTitle.textContent = '這一關過了';
    veilCopy.textContent = `龍宮清空。準備第 ${game.level + 1} 關。`;
    serveBtn.textContent = '下一關';
    veilHint.textContent = '空白鍵繼續';
    sealText.textContent = '過';
    resultScore.querySelector('strong').textContent = String(game.score);
    setLive(`過關。分數 ${game.score}。`);
  } else if (mode === 'lost') {
    kicker.textContent = '壓到底';
    veilTitle.textContent = '這一盤終了';
    veilCopy.textContent = '彩泡碰到了紅線。';
    serveBtn.textContent = '再來一局';
    veilHint.textContent = '空白鍵再來';
    sealText.textContent = '終';
    resultScore.querySelector('strong').textContent = String(game.score);
    setLive(`這一盤終了。分數 ${game.score}。`);
  }
  bestLine.textContent = `最佳 ${best}`;
  card.classList.remove('in');
  card.offsetWidth;
  card.classList.add('in');
}

function burst(x, y, color, count) {
  const n = reduce ? Math.min(6, count) : count;
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const s = 40 + Math.random() * 160;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 20,
      r: 1.6 + Math.random() * 2.8,
      life: 280 + Math.random() * 240,
      max: 520,
      color,
    });
  }
  if (particles.length > 220) particles.splice(0, particles.length - 220);
}

function floater(x, y, text, color) {
  floaters.push({ x, y, text, color, life: 700, max: 700 });
}

function startLevel(level, score) {
  game = createGame({ level, score });
  shot = null;
  ceilingY = CEILING_Y;
  dropAnim = 0;
  pendingDrop = false;
  resolveWait = 0;
  particles.length = 0;
  floaters.length = 0;
  falling.length = 0;
  popping.length = 0;
  mode = 'play';
  play('start');
  hud();
  veilState();
  statusEl.textContent = '瞄準射出。三顆同色就破。';
  setLive(`第 ${game.level} 關。瞄準射出。`);
}

function finishLost() {
  mode = 'lost';
  const record = saveBest();
  play('lose');
  hud();
  veilState();
  statusEl.textContent = record ? '新紀錄。彩泡碰到了紅線。' : '彩泡碰到了紅線。';
}

function finishWon() {
  mode = 'won';
  saveBest();
  play('win');
  hud();
  veilState();
  statusEl.textContent = '這一關清空了。';
}

function resolveShot(result) {
  const { popped, fallen, landed, matched } = result;
  game = result.game;
  if (landed && !matched) {
    play('stick');
    burst(landed.x, landed.y, '#f6e2b0', 8);
  }
  if (matched) {
    play('pop', game.combo);
    popped.forEach((bit) => {
      popping.push({ ...bit, life: 220, max: 220 });
      burst(bit.x, bit.y, '#fff4d6', 10);
    });
    if (fallen.length) {
      play('fall');
      fallen.forEach((bit) => {
        falling.push({ ...bit, vy: 40, life: 700, max: 700 });
      });
    }
    const gained = popped.length * 10 * Math.max(1, game.combo) + fallen.length * 20 * Math.max(1, game.combo);
    floater(landed.x, landed.y - 12, `+${gained}`, '#fff4d6');
    bump(scoreChip);
    shake = reduce ? 0 : Math.min(10, 3 + popped.length + fallen.length);
    flash = 0.7;
    if (fallen.length >= 4) showBanner('掉下來了', true);
    else if (game.combo >= 3) showBanner(`${game.combo} 連消`, true);
    else if (popped.length >= 5) showBanner('一大串');
    else showBanner('破了');
    navigator.vibrate && !reduce && navigator.vibrate(14);
  }
  hud();
  resolveWait = matched ? (reduce ? 80 : 280) : 40;
  mode = 'resolve';
  pendingDrop = shouldDrop(game);
}

function afterResolve() {
  if (game.won) {
    finishWon();
    return;
  }
  if (game.lost) {
    finishLost();
    return;
  }
  if (pendingDrop) {
    pendingDrop = false;
    mode = 'drop';
    dropAnim = reduce ? 1 : 0;
    play('drop');
    showBanner('頂棚下壓', true);
    shake = reduce ? 0 : 7;
    statusEl.textContent = '頂棚往下壓了一層。';
    return;
  }
  mode = 'play';
  statusEl.textContent = game.shotsUntilDrop <= 2 ? '再射幾顆，頂棚就要壓下來。' : '瞄準射出。三顆同色就破。';
}

function commitDrop() {
  const next = dropCeiling(game);
  game = next.game;
  ceilingY = CEILING_Y;
  dropAnim = 0;
  hud();
  if (game.lost) finishLost();
  else {
    mode = 'play';
    statusEl.textContent = '瞄準射出。三顆同色就破。';
  }
}

function shoot() {
  if (mode !== 'play' || shot) return;
  unlock();
  shot = launchShot(angle, game.current);
  play('shoot');
  hud();
}

function swap() {
  if (mode !== 'play' || shot) return;
  game = swapBubbles(game);
  play('swap');
  hud();
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
  };
}

function aimAt(point) {
  angle = angleFromPointer(point.x, point.y);
}

function tickFx(dt) {
  shake = Math.max(0, shake - dt * 0.02);
  flash = Math.max(0, flash - dt / 220);
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt / 1000;
    p.y += p.vy * dt / 1000;
    p.vy += 280 * dt / 1000;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i -= 1) {
    floaters[i].life -= dt;
    floaters[i].y -= dt * 0.04;
    if (floaters[i].life <= 0) floaters.splice(i, 1);
  }
  for (let i = popping.length - 1; i >= 0; i -= 1) {
    popping[i].life -= dt;
    if (popping[i].life <= 0) popping.splice(i, 1);
  }
  for (let i = falling.length - 1; i >= 0; i -= 1) {
    const bit = falling[i];
    bit.life -= dt;
    bit.vy += 980 * dt / 1000;
    bit.y += bit.vy * dt / 1000;
    if (bit.life <= 0 || bit.y > HEIGHT + 30) falling.splice(i, 1);
  }
}

function frame(now) {
  const dt = Math.min(32, last ? now - last : 16);
  last = now;
  if (bannerUntil && now > bannerUntil) bannerEl.hidden = true;

  if (mode === 'play' && shot) {
    const next = stepFlight(shot, dt / 1000);
    if (next.bounced) play('bounce');
    shot = next;
    if (flightStuck(game, shot) || shot.y < CEILING_Y) {
      const result = attachShot(game, shot.x, shot.y);
      shot = null;
      if (!result.landed && !result.game.lost && !result.game.won) {
        mode = 'play';
        hud();
      } else {
        resolveShot(result);
      }
    }
  } else if (mode === 'resolve') {
    resolveWait -= dt;
    if (resolveWait <= 0 && falling.length === 0 && popping.length === 0) afterResolve();
  } else if (mode === 'drop') {
    dropAnim = Math.min(1, dropAnim + dt / (reduce ? 1 : 280));
    ceilingY = CEILING_Y + dropAnim * ROW_H;
    if (dropAnim >= 1) commitDrop();
  }

  tickFx(dt);

  const preview = mode === 'play' && !shot ? previewPath(game, angle) : null;
  const heat = Math.max(0, Math.min(1, (lowestBottom({ ...game, ceilingY }) - (DANGER_Y - 90)) / 90));
  drawFrame(ctx, {
    game,
    time: now,
    reduce,
    dpr,
    shake,
    ceilingY: mode === 'drop' ? CEILING_Y + dropAnim * ROW_H : ceilingY,
    shot,
    preview,
    angle,
    particles,
    floaters,
    falling,
    popping,
    flash,
    dangerHeat: heat,
  });
  requestAnimationFrame(frame);
}

serveBtn.addEventListener('click', () => {
  unlock();
  if (mode === 'pause') {
    mode = 'play';
    veilState();
    hud();
    return;
  }
  if (mode === 'won') {
    startLevel(game.level + 1, game.score);
    return;
  }
  startLevel(1, 0);
});

pauseBtn.addEventListener('click', () => {
  unlock();
  if (mode === 'play') {
    mode = 'pause';
    play('ui');
  } else if (mode === 'pause') {
    mode = 'play';
  }
  hud();
  veilState();
});

muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  syncMute();
});

resetBtn.addEventListener('click', () => {
  unlock();
  startLevel(1, 0);
});

swapBtn.addEventListener('click', () => {
  unlock();
  swap();
});

canvas.addEventListener('pointermove', (event) => {
  const point = canvasPoint(event);
  pointer = point;
  if (mode === 'play') aimAt(point);
});

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  unlock();
  canvas.setPointerCapture(event.pointerId);
  const point = canvasPoint(event);
  pointer = point;
  if (mode === 'intro' || mode === 'lost') {
    ignoreShot = true;
    startLevel(1, 0);
    return;
  }
  if (mode === 'won') {
    ignoreShot = true;
    startLevel(game.level + 1, game.score);
    return;
  }
  if (mode === 'pause') return;
  if (mode !== 'play') return;
  if (point.x > WIDTH - 88 && point.y > HEIGHT - 78) {
    swap();
    return;
  }
  aimAt(point);
});

canvas.addEventListener('pointerup', (event) => {
  if (ignoreShot) {
    ignoreShot = false;
    return;
  }
  if (mode !== 'play') return;
  const point = canvasPoint(event);
  if (point.x > WIDTH - 88 && point.y > HEIGHT - 78) return;
  aimAt(point);
  shoot();
});

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  unlock();
  if (event.code === 'KeyM') {
    event.preventDefault();
    setMuted(!isMuted());
    syncMute();
    return;
  }
  if (event.code === 'KeyR') {
    event.preventDefault();
    startLevel(1, 0);
    return;
  }
  if (event.code === 'KeyP' || event.code === 'Space') {
    event.preventDefault();
    if (mode === 'play' && event.code === 'Space') shoot();
    else if (mode === 'play') {
      mode = 'pause';
      hud();
      veilState();
    } else if (mode === 'pause') {
      mode = 'play';
      hud();
      veilState();
    } else if (mode === 'won') startLevel(game.level + 1, game.score);
    else startLevel(1, 0);
    return;
  }
  if (event.code === 'KeyC' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    event.preventDefault();
    swap();
    return;
  }
  if (mode !== 'play') return;
  if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
    event.preventDefault();
    angle = clampAngle(angle - 0.06);
  } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
    event.preventDefault();
    angle = clampAngle(angle + 0.06);
  } else if (event.code === 'ArrowUp' || event.code === 'KeyW') {
    event.preventDefault();
    shoot();
  }
});

bestEl.textContent = String(best);
syncMute();
hud();
veilState();
requestAnimationFrame(frame);
