import { createGame, move } from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const BEST_KEY = 'erling-best-v1';
const DIRS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  a: 'left', A: 'left', d: 'right', D: 'right', w: 'up', W: 'up', s: 'down', S: 'down',
};
const NAMES = { left: '左', right: '右', up: '上', down: '下' };
const SLIDE_MS = 130;

const board = document.querySelector('#board');
const bezel = document.querySelector('#bezel');
const frame = document.querySelector('#frame');
const pits = document.querySelector('#pits');
const tilesEl = document.querySelector('#tiles');
const fxCanvas = document.querySelector('#fx');
const fxCtx = fxCanvas.getContext('2d');
const floats = document.querySelector('#floats');
const bannerEl = document.querySelector('#banner');
const flashEl = document.querySelector('#flash');
const veil = document.querySelector('#veil');
const card = veil.querySelector('.card');
const seal = document.querySelector('#seal');
const sealChar = document.querySelector('#sealChar');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const resultScore = document.querySelector('#resultScore');
const bestLine = document.querySelector('#bestLine');
const cta = document.querySelector('#cta');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const movesEl = document.querySelector('#moves');
const peakEl = document.querySelector('#peak');
const goalbar = document.querySelector('#goalbar');
const track = document.querySelector('#track');
const goalStat = document.querySelector('#goalStat');
const scoreStat = document.querySelector('#scoreStat');
const bestStat = document.querySelector('#bestStat');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const undoBtn = document.querySelector('#undo');
const muteBtn = document.querySelector('#mute');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const TINT = {
  2: '#d5e2f8', 4: '#c3d6fb', 8: '#6ea6ff', 16: '#5b86ff', 32: '#6d5cff', 64: '#a45bff',
  128: '#e256cf', 256: '#ff4f8d', 512: '#ff6a45', 1024: '#ff9f3c', 2048: '#ffc44d',
};

const pieces = new Map();
const particles = [];
const rings = [];
const undoStack = [];
let seq = 1;
let state = createGame();
let mode = 'ready';
let moves = 0;
let busy = false;
let queued = null;
let epoch = 0;
let primed = false;
let shownScore = 0;
let scoreJob = 0;
let bannerUntil = 0;
let gesture = null;
let fxOn = false;
let lastFrame = 0;
let fxSeed = 0xA5A5A5A5;

function fxRand() {
  fxSeed = (Math.imul(fxSeed, 1664525) + 1013904223) >>> 0;
  return fxSeed / 4294967296;
}

for (let i = 0; i < 16; i += 1) {
  const pit = document.createElement('div');
  pit.className = 'pit';
  pits.append(pit);
}

function tint(value) {
  return TINT[value] || '#5ddec0';
}

function peakOf(cells) {
  return cells.reduce((max, value) => Math.max(max, value), 0);
}

function metrics() {
  const gap = parseFloat(getComputedStyle(board).getPropertyValue('--gap')) || 10;
  const width = tilesEl.clientWidth;
  const tile = (width - 3 * gap) / 4;
  return { gap, tile };
}

function place(piece, animate) {
  const { gap, tile } = metrics();
  if (!(tile > 8)) return false;
  const column = piece.index % 4;
  const row = Math.floor(piece.index / 4);
  piece.el.style.width = `${tile}px`;
  piece.el.style.height = `${tile}px`;
  if (!animate || reduce) piece.el.style.transition = 'none';
  piece.el.style.transform = `translate3d(${column * (tile + gap)}px, ${row * (tile + gap)}px, 0)`;
  if (!animate || reduce) {
    void piece.el.offsetWidth;
    piece.el.style.transition = '';
  }
  return true;
}

function layoutAll(animate) {
  const { tile } = metrics();
  if (!(tile > 8)) {
    window.requestAnimationFrame(() => layoutAll(animate));
    return;
  }
  for (const piece of pieces.values()) place(piece, animate);
  fitCanvas();
}

function faceClass(value, anim) {
  const skin = value <= 2048 ? `v${value}` : 'vsuper';
  const digits = String(value).length;
  const size = digits >= 4 ? ' d4' : digits === 3 ? ' d3' : '';
  return `face ${skin}${size}${anim ? ` ${anim}` : ''}`;
}

function markPeak() {
  let best = 0;
  for (const piece of pieces.values()) best = Math.max(best, piece.value);
  for (const piece of pieces.values()) {
    const hot = piece.value === best && best >= 128 && !piece.face.classList.contains('pop') && !piece.face.classList.contains('born');
    piece.face.classList.toggle('peak', hot);
  }
}

function spawnPiece(index, value, anim) {
  const el = document.createElement('div');
  el.className = 'piece';
  const face = document.createElement('div');
  face.className = faceClass(value, anim);
  face.textContent = String(value);
  el.append(face);
  const piece = { id: seq, el, face, index, value };
  seq += 1;
  place(piece, false);
  pieces.set(piece.id, piece);
  tilesEl.append(el);
  if (anim) {
    face.addEventListener('animationend', () => {
      face.classList.remove(anim);
      markPeak();
    }, { once: true });
  }
  return piece;
}

function deal(animated) {
  tilesEl.replaceChildren();
  pieces.clear();
  let order = 0;
  state.cells.forEach((value, index) => {
    if (!value) return;
    const piece = spawnPiece(index, value, animated && !reduce ? 'born' : null);
    if (animated && !reduce) piece.face.style.animationDelay = `${order * 70}ms`;
    order += 1;
  });
  markPeak();
}

function cellCenter(index) {
  const { gap, tile } = metrics();
  const column = index % 4;
  const row = Math.floor(index / 4);
  return {
    x: column * (tile + gap) + tile / 2,
    y: row * (tile + gap) + tile / 2,
  };
}

function burst(index, value) {
  const center = cellCenter(index);
  const count = reduce ? 4 : value >= 2048 ? 48 : value >= 512 ? 28 : value >= 128 ? 18 : 12;
  const color = tint(value);
  for (let i = 0; i < count; i += 1) {
    const angle = fxRand() * Math.PI * 2;
    const force = (value >= 512 ? 0.22 : 0.14) * (0.45 + fxRand());
    particles.push({
      x: center.x,
      y: center.y,
      vx: Math.cos(angle) * force,
      vy: Math.sin(angle) * force - 0.05,
      life: 420 + fxRand() * 240,
      max: 660,
      color,
      w: 4 + fxRand() * 7,
      h: 3 + fxRand() * 6,
      r: 2 + fxRand() * 2.4,
      rot: fxRand() * 6,
      vr: (fxRand() - 0.5) * 0.02,
      kind: fxRand() > 0.45 ? 'shard' : 'spark',
    });
  }
  rings.push({ x: center.x, y: center.y, radius: 8, life: 320, max: 320, color });
  if (particles.length > 240) particles.splice(0, particles.length - 240);
  kickFx();
}

function floater(index, text) {
  const center = cellCenter(index);
  const el = document.createElement('b');
  el.className = 'floater';
  el.textContent = text;
  const { tile } = metrics();
  el.style.left = `${center.x}px`;
  el.style.top = `${center.y - tile * 0.42}px`;
  floats.append(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
  if (reduce) window.setTimeout(() => el.remove(), 400);
}

function banner(text, hot) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('hot', hot);
  bannerUntil = performance.now() + 880;
  kickFx();
}

function flare() {
  flashEl.hidden = false;
  flashEl.classList.remove('on');
  void flashEl.offsetWidth;
  flashEl.classList.add('on');
}

function shake(hard) {
  if (reduce) return;
  bezel.classList.remove('shake', 'shake-hard');
  void bezel.offsetWidth;
  bezel.classList.add(hard ? 'shake-hard' : 'shake');
}

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, tilesEl.clientWidth);
  const height = Math.max(1, tilesEl.clientHeight);
  const nextW = Math.round(width * dpr);
  const nextH = Math.round(height * dpr);
  if (fxCanvas.width !== nextW || fxCanvas.height !== nextH) {
    fxCanvas.width = nextW;
    fxCanvas.height = nextH;
  }
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawFx() {
  const width = tilesEl.clientWidth;
  const height = tilesEl.clientHeight;
  fxCtx.clearRect(0, 0, width, height);
  for (const bit of particles) {
    const alpha = Math.max(0, bit.life / bit.max);
    fxCtx.save();
    fxCtx.globalAlpha = alpha;
    fxCtx.translate(bit.x, bit.y);
    fxCtx.rotate(bit.rot);
    fxCtx.fillStyle = bit.color;
    if (bit.kind === 'spark') {
      fxCtx.beginPath();
      fxCtx.arc(0, 0, bit.r, 0, Math.PI * 2);
      fxCtx.fill();
    } else {
      fxCtx.fillRect(-bit.w / 2, -bit.h / 2, bit.w, bit.h);
    }
    fxCtx.restore();
  }
  fxCtx.globalAlpha = 1;
  for (const ring of rings) {
    fxCtx.globalAlpha = Math.max(0, ring.life / ring.max) * 0.75;
    fxCtx.strokeStyle = ring.color;
    fxCtx.lineWidth = 2;
    fxCtx.beginPath();
    fxCtx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    fxCtx.stroke();
  }
  fxCtx.globalAlpha = 1;
}

function kickFx() {
  if (fxOn) return;
  fxOn = true;
  lastFrame = 0;
  window.requestAnimationFrame(tickFx);
}

function tickFx(now) {
  const dt = Math.min(34, lastFrame ? now - lastFrame : 16);
  lastFrame = now;
  for (const bit of particles) {
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 0.0009 * dt;
    bit.rot += bit.vr * dt;
    bit.life -= dt;
  }
  for (let i = particles.length - 1; i >= 0; i -= 1) if (particles[i].life <= 0) particles.splice(i, 1);
  for (const ring of rings) {
    ring.radius += dt * 0.09;
    ring.life -= dt;
  }
  for (let i = rings.length - 1; i >= 0; i -= 1) if (rings[i].life <= 0) rings.splice(i, 1);
  if (bannerUntil && now > bannerUntil) bannerEl.hidden = true;
  drawFx();
  if (particles.length || rings.length || (bannerUntil && now < bannerUntil)) window.requestAnimationFrame(tickFx);
  else fxOn = false;
}

function bump(el) {
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function rememberBest() {
  let best = readBest();
  if (state.score > best) {
    best = state.score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* ignore */ }
    if (primed) bump(bestStat);
  }
  bestEl.textContent = String(best);
  bestLine.textContent = `最佳 ${best}`;
}

function snapScore() {
  window.cancelAnimationFrame(scoreJob);
  shownScore = state.score;
  scoreEl.textContent = String(shownScore);
}

function paintScore() {
  if (shownScore === state.score) {
    scoreEl.textContent = String(state.score);
    return;
  }
  window.cancelAnimationFrame(scoreJob);
  const step = () => {
    const diff = state.score - shownScore;
    if (!diff) return;
    const hop = Math.max(1, Math.round(Math.abs(diff) / 5));
    shownScore += Math.sign(diff) * hop;
    if ((diff > 0 && shownScore > state.score) || (diff < 0 && shownScore < state.score)) shownScore = state.score;
    scoreEl.textContent = String(shownScore);
    if (shownScore !== state.score) scoreJob = window.requestAnimationFrame(step);
  };
  scoreJob = window.requestAnimationFrame(step);
}

function syncHud() {
  const peak = peakOf(state.cells);
  if (primed && state.score > Number(scoreEl.textContent || 0)) bump(scoreStat);
  paintScore();
  movesEl.textContent = String(moves);
  peakEl.textContent = String(peak);
  const ratio = peak ? Math.min(100, (Math.log2(peak) / 11) * 100) : 0;
  goalbar.style.width = `${ratio}%`;
  track.classList.toggle('hot', peak >= 1024);
  track.classList.toggle('done', peak >= 2048);
  goalStat.setAttribute('aria-label', `最高 ${peak}，目標 2048`);
  track.setAttribute('aria-label', `目標進度 ${peak} / 2048`);
  undoBtn.disabled = busy || !undoStack.length || mode === 'ready';
  rememberBest();
  primed = true;
}

function say(text) {
  statusEl.textContent = text;
}

function announce(text) {
  liveEl.textContent = '';
  window.requestAnimationFrame(() => { liveEl.textContent = text; });
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function veilView(next) {
  if (next === 'won') {
    return {
      kicker: '達成',
      title: '2048',
      copy: '目標達成。盤面還在，可以繼續挑戰更高的數字。',
      cta: '繼續',
      hint: '空白鍵繼續',
      status: '湊到 2048，還可以繼續',
      live: `達成 2048。分數 ${state.score}。還可以繼續。`,
      seal: '成',
      sealClass: 'win',
      score: true,
    };
  }
  if (next === 'wonlost') {
    return {
      kicker: '達成',
      title: '2048',
      copy: '目標達成，這盤也剛好走完了。',
      cta: '再來一局',
      hint: '按 R 重開',
      status: '達成 2048，沒有步可走了',
      live: `達成 2048，並且沒有步可走了。分數 ${state.score}。`,
      seal: '成',
      sealClass: 'win',
      score: true,
    };
  }
  if (next === 'lost') {
    return {
      kicker: '終局',
      title: '走不動了',
      copy: '沒有可以合併的一步。再來一盤，衝更高的分數。',
      cta: '再來一局',
      hint: '按 R 重開',
      status: '沒有步可走了',
      live: `沒有步可走了。分數 ${state.score}。`,
      seal: '盡',
      sealClass: 'lose',
      score: true,
    };
  }
  return {
    kicker: '開局',
    title: '2048',
    copy: '滑動整排，相同數字合成下一個。目標是 2048，達成後還可以繼續。',
    cta: '開始',
    hint: '方向鍵、滑動，或按方向鈕',
    status: '按開始',
    live: '開局。滑動合併相同數字，湊到 2048。',
    seal: '',
    sealClass: 'win',
    score: false,
  };
}

function renderVeil() {
  const playing = mode === 'play';
  veil.hidden = playing;
  veil.classList.toggle('lost', mode === 'lost');
  veil.classList.toggle('won', mode === 'won' || mode === 'wonlost');
  const view = veilView(playing ? 'ready' : mode);
  if (!playing) {
    kicker.textContent = view.kicker;
    veilTitle.textContent = view.title;
    veilCopy.textContent = view.copy;
    cta.textContent = view.cta;
    veilHint.textContent = view.hint;
    seal.hidden = !view.seal;
    seal.classList.toggle('win', view.sealClass === 'win');
    seal.classList.toggle('lose', view.sealClass === 'lose');
    sealChar.textContent = view.seal;
    resultScore.hidden = !view.score;
    if (view.score) resultScore.querySelector('strong').textContent = String(state.score);
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
    say(view.status);
    announce(view.live);
  }
  undoBtn.disabled = !undoStack.length || mode === 'ready';
}

function begin(quiet) {
  if (mode !== 'ready') return;
  mode = 'play';
  renderVeil();
  say('方向鍵或滑動合併');
  if (!quiet) play('ui');
  announce('開始。滑動合併相同數字。');
}

function continueGame() {
  mode = 'play';
  renderVeil();
  say('已達成 2048，還可以繼續');
  play('ui');
  announce('繼續挑戰。');
}

function restart() {
  epoch += 1;
  busy = false;
  queued = null;
  undoStack.length = 0;
  moves = 0;
  state = createGame();
  mode = 'play';
  floats.replaceChildren();
  bannerEl.hidden = true;
  deal(true);
  syncHud();
  renderVeil();
  say('新的一局');
  play('ui');
  announce('新的一局。');
}

function undo() {
  if (busy || !undoStack.length || mode === 'ready') return;
  const snap = undoStack.pop();
  epoch += 1;
  queued = null;
  busy = false;
  moves = snap.moves;
  state = { cells: snap.cells, score: snap.score, won: snap.won, lost: snap.lost, rng: state.rng };
  mode = 'play';
  floats.replaceChildren();
  bannerEl.hidden = true;
  deal(false);
  syncHud();
  renderVeil();
  say('已撤銷上一步');
  play('undo');
  announce(`已撤銷上一步。分數 ${state.score}。`);
}

function blocked() {
  shake(false);
  play('block');
  say('這個方向沒有步');
  announce('這個方向沒有步。');
}

function startSlide(trace) {
  const byIndex = new Map();
  for (const piece of pieces.values()) byIndex.set(piece.index, piece);
  for (const shift of trace.shifts) {
    const piece = byIndex.get(shift.from);
    if (!piece) continue;
    piece.index = shift.to;
    piece.merging = shift.merge;
    if (shift.merge) piece.el.style.zIndex = '3';
    place(piece, true);
  }
}

function land(trace, prevPeak) {
  for (const piece of [...pieces.values()]) {
    if (!piece.merging) continue;
    pieces.delete(piece.id);
    piece.el.remove();
  }
  for (const merge of trace.merges) spawnPiece(merge.at, merge.value, reduce ? null : 'pop');
  if (trace.spawned) spawnPiece(trace.spawned.at, trace.spawned.value, reduce ? null : 'born');
  for (const piece of pieces.values()) {
    piece.merging = false;
    piece.el.style.zIndex = '';
  }
  for (const merge of trace.merges) {
    burst(merge.at, merge.value);
    floater(merge.at, `+${merge.value}`);
  }
  const biggest = trace.merges.reduce((max, merge) => Math.max(max, merge.value), 0);
  if (biggest >= 2048) banner('達成 2048', true);
  else if (biggest >= 64 && biggest > prevPeak) banner(`新高 ${biggest}`, biggest >= 512);
  else if (trace.merges.length >= 2) banner(`連併 ×${trace.merges.length}`, false);
  if (biggest >= 256) flare();
  if (biggest >= 128) shake(biggest >= 512);
  reconcile();
  markPeak();
}

function reconcile() {
  const got = Array(16).fill(0);
  for (const piece of pieces.values()) {
    if (got[piece.index]) {
      deal(false);
      return;
    }
    got[piece.index] = piece.value;
  }
  if (got.some((value, index) => value !== state.cells[index])) deal(false);
}

function pump() {
  if (busy || mode !== 'play' || !queued) return;
  const dir = queued;
  queued = null;
  commit(dir);
}

function commit(dir) {
  const snap = { cells: state.cells.slice(), score: state.score, won: state.won, lost: state.lost, moves };
  const next = move(state, dir);
  if (next === state) {
    blocked();
    return;
  }
  undoStack.push(snap);
  if (undoStack.length > 40) undoStack.shift();
  const wasWon = state.won;
  const trace = next.trace;
  moves += 1;
  state = { cells: next.cells, score: next.score, won: next.won, lost: next.lost, rng: state.rng };
  busy = true;
  undoBtn.disabled = true;
  const token = epoch;
  const prevPeak = peakOf(snap.cells);
  startSlide(trace);
  syncHud();
  play('slide');
  const gained = trace.merges.map((merge) => merge.value).join('、');
  say(gained ? `合成 ${gained}` : '已滑動');
  announce(`第 ${moves} 步，向${NAMES[dir]}。${gained ? `合成 ${gained}。` : '沒有合併。'}分數 ${state.score}。`);
  window.setTimeout(() => {
    if (token !== epoch) return;
    land(trace, prevPeak);
    const justWon = !wasWon && state.won;
    const biggest = trace.merges.reduce((max, merge) => Math.max(max, merge.value), 0);
    if (justWon) play('win', biggest);
    else if (state.lost) play('lose');
    else if (biggest) play('merge', biggest);
    if (justWon || state.lost) {
      window.setTimeout(() => {
        if (token !== epoch) return;
        busy = false;
        queued = null;
        if (justWon && state.lost) mode = 'wonlost';
        else if (justWon) mode = 'won';
        else mode = 'lost';
        snapScore();
        renderVeil();
        syncHud();
      }, reduce ? 0 : 280);
      return;
    }
    busy = false;
    syncHud();
    pump();
  }, reduce ? 0 : SLIDE_MS);
}

function go(dir) {
  if (!dir) return;
  if (mode === 'ready') begin(true);
  if (mode !== 'play') return;
  if (busy) {
    queued = dir;
    return;
  }
  commit(dir);
}

function onVeilAction() {
  unlock();
  if (mode === 'ready') begin(false);
  else if (mode === 'won') continueGame();
  else if (mode === 'lost' || mode === 'wonlost') restart();
}

cta.addEventListener('click', onVeilAction);

undoBtn.addEventListener('click', () => {
  unlock();
  undo();
});

muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  renderMute();
});

document.querySelector('#reset').addEventListener('click', () => {
  unlock();
  if (mode === 'ready') {
    state = createGame();
    deal(true);
    syncHud();
    play('ui');
    return;
  }
  restart();
});

document.querySelector('#pad').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  unlock();
  go(button.dataset.dir);
});

frame.addEventListener('pointerdown', (event) => {
  if (event.button) return;
  if (event.target.closest('button, a, .card')) return;
  gesture = { x: event.clientX, y: event.clientY, id: event.pointerId };
  try { frame.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
});

frame.addEventListener('pointerup', (event) => {
  if (!gesture || gesture.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  gesture = null;
  if (Math.hypot(dx, dy) < 24) return;
  unlock();
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  go(dir);
});

frame.addEventListener('pointercancel', () => { gesture = null; });
frame.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const dir = DIRS[event.key];
  const onControl = event.target instanceof Element && event.target.closest('button, a');
  if ((event.key === ' ' || event.key === 'Enter') && onControl) return;
  if (dir || event.key === ' ' || event.key.startsWith('Arrow')) event.preventDefault();
  if (dir) {
    unlock();
    go(dir);
    return;
  }
  if (event.key === 'z' || event.key === 'Z' || event.key === 'Backspace') {
    event.preventDefault();
    unlock();
    undo();
  } else if (event.key === 'm' || event.key === 'M') {
    unlock();
    setMuted(!isMuted());
    renderMute();
  } else if (event.key === 'r' || event.key === 'R') {
    unlock();
    if (mode === 'ready') {
      state = createGame();
      deal(true);
      syncHud();
    } else restart();
  } else if (event.key === ' ' || event.key === 'Enter') {
    onVeilAction();
  }
});

window.addEventListener('resize', () => layoutAll(false));
if (window.ResizeObserver) new ResizeObserver(() => layoutAll(false)).observe(tilesEl);

renderMute();
deal(true);
syncHud();
renderVeil();
layoutAll(false);
