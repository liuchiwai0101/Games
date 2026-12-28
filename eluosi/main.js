import {
  COLS, HIDDEN, ROWS, cellsOf, createGame, filledRows, gravityMs, hardDrop,
  lockAndClear, softDrop, stepGravity, tryMove, tryRotate,
} from './game.js';
import { drawBoard, drawPreview } from './draw.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const BEST_KEY = 'eluosi-best-v1';
const DAS = 160;
const ARR = 40;
const LOCK_MS = 480;
const CLEAR_MS = 280;

const boardEl = document.querySelector('#board');
const ctx = boardEl.getContext('2d');
const nextEl = document.querySelector('#next');
const next2El = document.querySelector('#next2');
const veil = document.querySelector('#veil');
const card = document.querySelector('#card');
const seal = document.querySelector('#seal');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const resultScore = document.querySelector('#resultScore');
const bestLine = document.querySelector('#bestLine');
const startBtn = document.querySelector('#start');
const pauseBtn = document.querySelector('#pause');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const levelEl = document.querySelector('#level');
const linesEl = document.querySelector('#lines');
const scoreStat = document.querySelector('#scoreStat');
const levelStat = document.querySelector('#levelStat');
const lineStat = document.querySelector('#lineStat');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const bannerEl = document.querySelector('#banner');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const particles = [];
const rings = [];
const floaters = [];
let game = createGame();
let mode = 'ready';
let best = 0;
let cell = 28;
let dpr = 1;
let dropAcc = 0;
let lockAcc = 0;
let clearAcc = 0;
let clearing = [];
let shownBoard = game.board;
let lastTime = 0;
let shake = 0;
let lockFlash = 0;
let bannerUntil = 0;
let holdDir = 0;
let dasAcc = 0;
let arrAcc = 0;
let softHeld = false;
let gesture = null;
let beforeLevel = 0;

try { best = Number(localStorage.getItem(BEST_KEY) || 0); } catch { best = 0; }

function live(text) { liveEl.textContent = text; }

function bump(el) {
  el.classList.remove('pop');
  el.offsetWidth;
  el.classList.add('pop');
}

function showBanner(text, hot) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('hot', !!hot);
  bannerUntil = performance.now() + 780;
}

function paintMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function hud(animate) {
  scoreEl.textContent = String(game.score);
  bestEl.textContent = String(best);
  levelEl.textContent = String(game.level + 1);
  linesEl.textContent = String(game.lines);
  bestLine.textContent = `最佳 ${best}`;
  if (animate) {
    bump(scoreStat);
    bump(lineStat);
  }
}

function saveBest() {
  if (game.score > best) {
    best = game.score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* ignore */ }
    hud(true);
  }
}

function touchUi() {
  return getComputedStyle(document.querySelector('.pad')).display !== 'none';
}

function resize() {
  const stage = boardEl.closest('.stage');
  const side = document.querySelector('.side');
  const bezel = boardEl.closest('.bezel');
  const play = document.querySelector('.play');
  const gap = parseFloat(getComputedStyle(play).columnGap || getComputedStyle(play).gap) || 8;
  const bezelStyle = getComputedStyle(bezel);
  const padX = parseFloat(bezelStyle.paddingLeft) + parseFloat(bezelStyle.paddingRight);
  const padY = parseFloat(bezelStyle.paddingTop) + parseFloat(bezelStyle.paddingBottom);
  const maxW = Math.max(120, stage.clientWidth - (side?.offsetWidth || 0) - gap - padX - 2);
  const maxH = Math.max(240, stage.clientHeight - padY - 2);
  cell = Math.max(12, Math.floor(Math.min(maxW / COLS, maxH / ROWS)));
  const cssW = cell * COLS;
  const cssH = cell * ROWS;
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  boardEl.style.width = `${cssW}px`;
  boardEl.style.height = `${cssH}px`;
  boardEl.width = Math.round(cssW * dpr);
  boardEl.height = Math.round(cssH * dpr);
  for (const canvas of [nextEl, next2El]) {
    const box = canvas.clientWidth || 72;
    canvas.width = Math.round(box * dpr);
    canvas.height = Math.round(box * dpr);
  }
}

function spawnBits(rows, tetris) {
  const colors = tetris
    ? ['#fff4cc', '#e4c27a', '#e24b4b', '#3ec8d8']
    : ['#e4c27a', '#f6efe4', '#d4453a', '#3ec8d8'];
  for (const y of rows) {
    const py = (y - HIDDEN + 0.5) * cell;
    rings.push({
      x: (COLS * cell) / 2, y: py, radius: 8, life: 360, max: 360, color: 'rgba(255, 230, 170, 0.9)',
    });
    const count = reduce ? 6 : tetris ? 18 : 10;
    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: Math.random() * COLS * cell,
        y: py,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.7) * 0.32,
        life: 420 + Math.random() * 260,
        max: 680,
        color: colors[i % colors.length],
        w: 3 + Math.random() * 6,
        h: 2 + Math.random() * 5,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.02,
        kind: Math.random() > 0.45 ? 'shard' : 'spark',
      });
    }
  }
  if (particles.length > 280) particles.splice(0, particles.length - 280);
}

function stampBoard() {
  const board = game.board.map((row) => row.slice());
  if (game.piece) {
    for (const [x, y] of cellsOf(game.piece)) {
      if (y >= 0 && y < board.length && x >= 0 && x < COLS) board[y][x] = game.piece.type;
    }
  }
  return board;
}

function veilCopyFor() {
  const touch = touchUi();
  if (mode === 'pause') {
    return {
      kicker: '暫停', title: '歇一口氣', copy: '方塊還停在井裡。', cta: '繼續',
      hint: touch ? '點繼續' : '空白鍵或 P 繼續', status: '已暫停', live: '暫停。',
    };
  }
  if (mode === 'lost') {
    return {
      kicker: '堆到頂',
      title: '這一盤終了',
      copy: `消去 ${game.lines} 行，升到等級 ${game.level + 1}。`,
      cta: '再來一局',
      hint: touch ? '點再來一局' : '空白鍵再來',
      status: '井滿了',
      live: `這一盤終了。得分 ${game.score}，消去 ${game.lines} 行。`,
    };
  }
  return {
    kicker: '漆匣',
    title: '俄羅斯方塊',
    copy: '移動、旋轉、落下。\n填滿整行就消去。堆到頂就結束。',
    cta: '開局',
    hint: touch ? '下面的鍵移動、旋轉、落下' : '方向鍵移動旋轉，空白鍵直落',
    status: '按開局開始',
    live: '開局前。移動、旋轉、落下，消掉整行。',
  };
}

function syncVeil() {
  const playing = mode === 'play' || mode === 'clear';
  veil.hidden = playing;
  veil.classList.toggle('lost', mode === 'lost');
  veil.classList.toggle('pause', mode === 'pause');
  seal.hidden = mode !== 'lost';
  if (mode === 'lost') {
    resultScore.hidden = false;
    resultScore.querySelector('strong').textContent = String(game.score);
  } else resultScore.hidden = true;
  if (!playing) {
    const copy = veilCopyFor();
    kicker.textContent = copy.kicker;
    veilTitle.textContent = copy.title;
    veilCopy.textContent = copy.copy;
    startBtn.textContent = copy.cta;
    veilHint.textContent = copy.hint;
    statusEl.textContent = copy.status;
    live(copy.live);
    card.classList.remove('in');
    card.offsetWidth;
    card.classList.add('in');
  }
  pauseBtn.textContent = mode === 'pause' ? '繼續' : '暫停';
  pauseBtn.disabled = mode !== 'play' && mode !== 'pause' && mode !== 'clear';
}

function preview() {
  drawPreview(nextEl, game.queue[0], dpr);
  drawPreview(next2El, game.queue[1], dpr);
}

function startGame() {
  unlock();
  game = createGame();
  shownBoard = game.board;
  mode = 'play';
  dropAcc = 0;
  lockAcc = 0;
  clearAcc = 0;
  clearing = [];
  particles.length = 0;
  rings.length = 0;
  floaters.length = 0;
  shake = 0;
  holdDir = 0;
  play('start');
  hud(false);
  preview();
  veil.hidden = true;
  pauseBtn.disabled = false;
  pauseBtn.textContent = '暫停';
  statusEl.textContent = '移動、旋轉、落下';
  live('開局。移動、旋轉、落下，消掉整行。');
}

function pauseGame() {
  if (mode !== 'play' && mode !== 'clear') return;
  mode = 'pause';
  play('pause');
  syncVeil();
}

function resumeGame() {
  if (mode !== 'pause') return;
  mode = clearing.length ? 'clear' : 'play';
  veil.hidden = true;
  pauseBtn.textContent = '暫停';
  statusEl.textContent = '移動、旋轉、落下';
  live('繼續。');
}

function afterSettle() {
  hud(game.lastClear > 0);
  preview();
  saveBest();
  if (game.lastClear) {
    floaters.push({
      x: (COLS * cell) / 2,
      y: ROWS * cell * 0.42,
      text: `+${game.lastGain}`,
      color: '#fff4cc',
      life: 700,
      max: 700,
    });
    statusEl.textContent = `消去 ${game.lines} 行`;
  }
  if (game.level > beforeLevel) {
    play('level');
    bump(levelStat);
    showBanner(`等級 ${game.level + 1}`, true);
  }
  shownBoard = game.board;
  if (!game.alive) {
    mode = 'lost';
    play('lose');
    saveBest();
    syncVeil();
    if (navigator.vibrate && !reduce) navigator.vibrate(40);
  } else {
    mode = 'play';
  }
}

function settleNow() {
  game = lockAndClear(game);
  clearing = [];
  afterSettle();
}

function beginLock() {
  if (!game.piece || mode !== 'play') return;
  beforeLevel = game.level;
  const stamped = stampBoard();
  const rows = filledRows(stamped);
  play('lock');
  lockFlash = 1;
  if (rows.length) {
    shownBoard = stamped;
    clearing = rows;
    mode = 'clear';
    clearAcc = 0;
    spawnBits(rows, rows.length === 4);
    shake = rows.length === 4 ? 10 : 4;
    play(rows.length === 4 ? 'tetris' : 'clear', rows.length);
    showBanner(rows.length === 4 ? '四行！' : rows.length === 3 ? '三行' : rows.length === 2 ? '兩行' : '消行', rows.length >= 3);
    if (navigator.vibrate && !reduce) navigator.vibrate(rows.length === 4 ? 28 : 14);
    return;
  }
  settleNow();
}

function act(kind) {
  if (mode === 'ready' || mode === 'lost') {
    if (kind === 'hard' || kind === 'rotate') startGame();
    return;
  }
  if (mode === 'pause') {
    if (kind === 'rotate') resumeGame();
    return;
  }
  if (mode !== 'play' || !game.piece) return;
  unlock();
  if (kind === 'left' || kind === 'right') {
    const moved = tryMove(game, kind === 'left' ? -1 : 1, 0);
    if (moved.moved) {
      game = moved.game;
      lockAcc = 0;
      play('move');
    }
  } else if (kind === 'rotate' || kind === 'rotateccw') {
    const rotated = tryRotate(game, kind === 'rotateccw' ? -1 : 1);
    if (rotated.rotated) {
      game = rotated.game;
      lockAcc = 0;
      play('rotate');
    }
  } else if (kind === 'soft') {
    const dropped = softDrop(game);
    game = dropped.game;
    if (dropped.dropped) {
      play('soft');
      hud(false);
    }
  } else if (kind === 'hard') {
    const dropped = hardDrop(game);
    game = dropped.game;
    play('hard');
    shake = Math.max(shake, 5);
    hud(false);
    beginLock();
  }
}

function tick(now) {
  const dt = Math.min(40, now - (lastTime || now));
  lastTime = now;
  if (mode === 'play' && game.piece) {
    if (holdDir) {
      dasAcc += dt;
      if (dasAcc >= DAS) {
        arrAcc += dt;
        while (arrAcc >= ARR) {
          arrAcc -= ARR;
          act(holdDir < 0 ? 'left' : 'right');
        }
      }
    }
    const grounded = !tryMove(game, 0, 1).moved;
    if (grounded) {
      lockAcc += dt;
      if (lockAcc >= LOCK_MS) beginLock();
    } else {
      lockAcc = 0;
      const gravity = softHeld ? Math.min(40, gravityMs(game.level) / 8) : gravityMs(game.level);
      dropAcc += dt;
      while (dropAcc >= gravity && mode === 'play' && game.piece && tryMove(game, 0, 1).moved) {
        dropAcc -= gravity;
        if (softHeld) {
          const dropped = softDrop(game);
          game = dropped.game;
          hud(false);
        } else {
          game = stepGravity(game).game;
        }
      }
    }
  } else if (mode === 'clear') {
    clearAcc += dt;
    if (clearAcc >= (reduce ? 80 : CLEAR_MS)) settleNow();
  }

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 0.0009 * dt;
    p.life -= dt;
    p.rot += p.vr * dt;
  }
  for (let i = particles.length - 1; i >= 0; i -= 1) if (particles[i].life <= 0) particles.splice(i, 1);
  for (const ring of rings) {
    ring.radius += dt * 0.14;
    ring.life -= dt;
  }
  for (let i = rings.length - 1; i >= 0; i -= 1) if (rings[i].life <= 0) rings.splice(i, 1);
  for (const floater of floaters) {
    floater.y -= dt * 0.05;
    floater.life -= dt;
  }
  for (let i = floaters.length - 1; i >= 0; i -= 1) if (floaters[i].life <= 0) floaters.splice(i, 1);
  shake = Math.max(0, shake - dt * 0.03);
  lockFlash = Math.max(0, lockFlash - dt / 180);
  if (!bannerEl.hidden && now > bannerUntil) bannerEl.hidden = true;

  drawBoard(ctx, {
    cell, time: now, reduce, dpr,
    board: mode === 'clear' ? shownBoard : game.board,
    piece: mode === 'play' ? game.piece : null,
    flashRows: mode === 'clear' ? clearing : null,
    lockFlash: lockFlash > 0,
    shake,
    particles, rings, floaters,
  });
  requestAnimationFrame(tick);
}

function onKey(event, down) {
  const code = event.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(code)) event.preventDefault();
  if (!down) {
    if ((code === 'ArrowLeft' || code === 'KeyA') && holdDir < 0) holdDir = 0;
    if ((code === 'ArrowRight' || code === 'KeyD') && holdDir > 0) holdDir = 0;
    if (code === 'ArrowDown' || code === 'KeyS') softHeld = false;
    return;
  }
  if (event.repeat && (code === 'ArrowUp' || code === 'Space' || code === 'KeyZ' || code === 'KeyX' || code === 'KeyW')) return;
  if (code === 'KeyM') { unlock(); setMuted(!isMuted()); paintMute(); return; }
  if (code === 'KeyR') { startGame(); return; }
  if (code === 'KeyP') {
    if (mode === 'play' || mode === 'clear') pauseGame();
    else if (mode === 'pause') resumeGame();
    else startGame();
    return;
  }
  if (code === 'Space') {
    if (mode === 'pause') resumeGame();
    else if (mode === 'ready' || mode === 'lost') startGame();
    else act('hard');
    return;
  }
  if (code === 'ArrowLeft' || code === 'KeyA') {
    holdDir = -1; dasAcc = 0; arrAcc = 0; act('left');
  } else if (code === 'ArrowRight' || code === 'KeyD') {
    holdDir = 1; dasAcc = 0; arrAcc = 0; act('right');
  } else if (code === 'ArrowDown' || code === 'KeyS') {
    softHeld = true; act('soft');
  } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'KeyX') {
    act('rotate');
  } else if (code === 'KeyZ') {
    act('rotateccw');
  }
}

startBtn.addEventListener('click', () => {
  unlock();
  if (mode === 'pause') resumeGame();
  else startGame();
});
pauseBtn.addEventListener('click', () => {
  unlock();
  if (mode === 'play' || mode === 'clear') pauseGame();
  else if (mode === 'pause') resumeGame();
});
muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  paintMute();
  play('ui');
});
resetBtn.addEventListener('click', () => startGame());

document.querySelectorAll('.pad button').forEach((btn) => {
  const kind = btn.dataset.act;
  btn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    btn.setPointerCapture(event.pointerId);
    unlock();
    if (kind === 'left' || kind === 'right') {
      holdDir = kind === 'left' ? -1 : 1;
      dasAcc = 0;
      arrAcc = 0;
    }
    if (kind === 'soft') softHeld = true;
    act(kind);
  });
  const release = () => {
    if (kind === 'left' || kind === 'right') holdDir = 0;
    if (kind === 'soft') softHeld = false;
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
});

boardEl.addEventListener('pointerdown', (event) => {
  gesture = { x: event.clientX, y: event.clientY, t: performance.now() };
});
boardEl.addEventListener('pointerup', (event) => {
  if (!gesture) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  const dt = performance.now() - gesture.t;
  gesture = null;
  unlock();
  if (Math.hypot(dx, dy) < 18) {
    act('rotate');
    return;
  }
  if (Math.abs(dx) > Math.abs(dy)) act(dx > 0 ? 'right' : 'left');
  else if (dy > 40 && dt < 280) act('hard');
  else if (dy > 18) act('soft');
});
boardEl.addEventListener('pointercancel', () => { gesture = null; });
boardEl.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => onKey(event, true));
window.addEventListener('keyup', (event) => onKey(event, false));
window.addEventListener('resize', () => { resize(); preview(); });
if (window.ResizeObserver) {
  new ResizeObserver(() => { resize(); preview(); }).observe(boardEl.closest('.stage'));
}

resize();
requestAnimationFrame(() => { resize(); preview(); });
hud(false);
paintMute();
preview();
syncVeil();
requestAnimationFrame(tick);
