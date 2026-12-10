import { HEIGHT, WIDTH, classic, move, options } from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SLIDE_MS = REDUCE ? 0 : 220;
const BEST_KEY = 'huarong-best';

const META = {
  cao: { klass: 'cao', role: '主公', burst: '#e25a45' },
  guan: { klass: 'guan', role: '', burst: '#3eae78' },
  zhang: { klass: 'zhang tall', role: '', burst: '#d9c7a8' },
  zhao: { klass: 'zhao tall', role: '', burst: '#d5dbe6' },
  ma: { klass: 'ma tall', role: '', burst: '#9eb0d8' },
  huang: { klass: 'huang tall', role: '', burst: '#e0b06a' },
  s1: { klass: 'soldier', role: '', burst: '#e2d0b0' },
  s2: { klass: 'soldier', role: '', burst: '#e2d0b0' },
  s3: { klass: 'soldier', role: '', burst: '#e2d0b0' },
  s4: { klass: 'soldier', role: '', burst: '#e2d0b0' },
};

const ARROW = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  a: [-1, 0], A: [-1, 0], d: [1, 0], D: [1, 0],
  w: [0, -1], W: [0, -1], s: [0, 1], S: [0, 1],
};

const ROWS = ['頂', '上', '中', '下', '底'];
const COLS = ['左', '中左', '中右', '右'];

const board = document.querySelector('#board');
const bezel = document.querySelector('.bezel');
const dust = document.querySelector('#dust');
const dctx = dust.getContext('2d');
const veil = document.querySelector('#veil');
const seal = document.querySelector('#seal');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const bestLine = document.querySelector('#bestLine');
const resultEl = document.querySelector('#result');
const goBtn = document.querySelector('#go');
const statusEl = document.querySelector('#status');
const movesEl = document.querySelector('#moves');
const bestEl = document.querySelector('#best');
const whoName = document.querySelector('#whoName');
const swatch = document.querySelector('#swatch');
const exitText = document.querySelector('#exitText');
const exitTag = document.querySelector('.exit-tag');
const undoBtn = document.querySelector('#undo');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const padButtons = [...document.querySelectorAll('.pad button')];

const els = new Map();
const history = [];
const held = [];
const sparks = [];
const chevs = ['up', 'down', 'left', 'right'].map((name) => {
  const el = document.createElement('i');
  el.className = `chev ${name}`;
  el.dataset.dir = { up: '0,-1', down: '0,1', left: '-1,0', right: '1,0' }[name];
  el.hidden = true;
  el.setAttribute('aria-hidden', 'true');
  board.append(el);
  return el;
});

const ghost = document.createElement('div');
ghost.className = 'ghost';
ghost.hidden = true;
ghost.setAttribute('aria-hidden', 'true');
board.append(ghost);

const shadow = document.createElement('div');
shadow.className = 'land-shadow';
shadow.hidden = true;
shadow.setAttribute('aria-hidden', 'true');
board.append(shadow);

const motes = Array.from({ length: 26 }, (_, i) => ({
  x: ((i * 37) % 100) / 100,
  y: ((i * 53) % 100) / 100,
  r: 0.6 + (i % 5) * 0.28,
  s: 0.000045 + (i % 4) * 0.00002,
  a: 0.1 + (i % 3) * 0.07,
  p: i * 0.7,
}));

let state = classic();
let selected = 'cao';
let mode = 'intro';
let animating = false;
let drag = null;
let padHeld = { on: false, dx: 0, dy: 0 };
let swallowClick = false;
let cellW = 0;
let cellH = 0;
let sayTimer = 0;
let rejectAt = 0;
let lastFrame = 0;
let motionToken = 0;

function readBest() {
  try {
    const n = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeBest(n) {
  try {
    localStorage.setItem(BEST_KEY, String(n));
  } catch {
    /* ignore private-mode storage */
  }
}

function metrics() {
  cellW = board.clientWidth / WIDTH;
  cellH = board.clientHeight / HEIGHT;
  return cellW > 2 && cellH > 2;
}

function sizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = board.clientWidth;
  const h = board.clientHeight;
  if (!w || !h) return;
  dust.width = Math.max(1, Math.round(w * dpr));
  dust.height = Math.max(1, Math.round(h * dpr));
  dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function apply(el, x, y, w, h) {
  const inset = Math.max(4, Math.round(Math.min(cellW, cellH) * 0.055));
  const width = Math.max(8, w * cellW - inset * 2);
  const height = Math.max(8, h * cellH - inset * 2);
  el.style.width = `${Math.round(width)}px`;
  el.style.height = `${Math.round(height)}px`;
  el.style.transform = `translate3d(${Math.round(x * cellW + inset)}px, ${Math.round(y * cellH + inset)}px, 0)`;
}

function placeAll(animate) {
  if (!metrics()) return;
  board.classList.toggle('instant', !animate || REDUCE);
  for (const piece of state.pieces) {
    if (drag && drag.id === piece.id) continue;
    apply(els.get(piece.id), piece.x, piece.y, piece.w, piece.h);
  }
  if (!animate || REDUCE) {
    void board.offsetWidth;
    board.classList.remove('instant');
  }
}

function pieceById(id) {
  return state.pieces.find((piece) => piece.id === id);
}

function centerOf(piece) {
  return {
    x: (piece.x + piece.w / 2) * cellW,
    y: (piece.y + piece.h / 2) * cellH,
  };
}

function travel(id, dx, dy) {
  let n = 0;
  let cursor = state;
  while (n < 6) {
    const next = move(cursor, id, dx, dy);
    if (next === cursor) break;
    cursor = next;
    n += 1;
  }
  return n;
}

function rubber(value, min, max) {
  if (value < min) return min - Math.min(0.16, (min - value) * 0.2);
  if (value > max) return max + Math.min(0.16, (value - max) * 0.2);
  return value;
}

function roundHalf(n) {
  return Math.sign(n) * Math.round(Math.abs(n));
}

function axisDelta(raw, neg, pos) {
  const min = -neg;
  const max = pos;
  const shown = rubber(raw, min, max);
  const legal = Math.max(min, Math.min(max, raw));
  const steps = Math.max(min, Math.min(max, roundHalf(legal)));
  return { shown, steps };
}

function burst(x, y, color, count, power) {
  const n = REDUCE ? Math.min(6, count) : count;
  for (let i = 0; i < n; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const force = power * (0.45 + Math.random() * 0.85);
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * force,
      vy: Math.sin(angle) * force - power * 0.25,
      life: 460 + Math.random() * 320,
      max: 780,
      color,
      w: 2 + Math.random() * 6,
      h: Math.random() > 0.5 ? 1.6 : 2 + Math.random() * 4,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.012,
    });
  }
  if (sparks.length > 240) sparks.splice(0, sparks.length - 240);
}

function exitOpen() {
  const filled = new Set();
  for (const piece of state.pieces) {
    for (let y = piece.y; y < piece.y + piece.h; y += 1) {
      for (let x = piece.x; x < piece.x + piece.w; x += 1) filled.add(`${x},${y}`);
    }
  }
  return !filled.has('1,4') && !filled.has('2,4');
}

function statusText() {
  if (mode === 'intro') return '滑動木塊，把曹操移到底下的出口。';
  if (mode === 'won' || state.won) return `曹操脫身，共 ${state.moves} 步。`;
  return `已走 ${state.moves} 步。拖動木塊，送曹操到出口。`;
}

function say(text, hold) {
  statusEl.textContent = text;
  window.clearTimeout(sayTimer);
  sayTimer = 0;
  if (hold) {
    sayTimer = window.setTimeout(() => {
      sayTimer = 0;
      if (mode === 'play' && !state.won) statusEl.textContent = statusText();
    }, hold);
  }
}

function labelFor(piece) {
  const where = `${ROWS[piece.y] || ''}${COLS[piece.x] || ''}`;
  const role = META[piece.id].role ? `，${META[piece.id].role}` : '';
  const ways = options(state, piece.id).length;
  const picked = piece.id === selected ? '，已選' : '';
  const can = ways ? `，可走 ${ways} 向` : '，暫時不能移動';
  return `${piece.name}${role}，${where}${picked}${can}`;
}

function renderBest() {
  const best = readBest();
  if (!best) {
    bestEl.textContent = '尚未';
    bestEl.classList.add('word');
  } else {
    bestEl.textContent = String(best);
    bestEl.classList.remove('word');
  }
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function drawChevrons() {
  const piece = pieceById(selected);
  const ways = piece && mode === 'play' && !animating && !drag ? options(state, piece.id) : [];
  for (const chev of chevs) {
    const way = ways.find(([dx, dy]) => `${dx},${dy}` === chev.dataset.dir);
    if (!way || !cellW) {
      chev.hidden = true;
      continue;
    }
    const [dx, dy] = way;
    const cx = (piece.x + piece.w / 2 + dx * (piece.w / 2 + 0.5)) * cellW;
    const cy = (piece.y + piece.h / 2 + dy * (piece.h / 2 + 0.5)) * cellH;
    chev.hidden = false;
    chev.style.left = `${cx}px`;
    chev.style.top = `${cy}px`;
  }
}

function sync() {
  for (const piece of state.pieces) {
    const el = els.get(piece.id);
    el.classList.toggle('on', mode === 'play' && piece.id === selected);
    el.setAttribute('aria-pressed', piece.id === selected ? 'true' : 'false');
    el.setAttribute('aria-label', labelFor(piece));
  }
  const nextMoves = String(state.moves);
  if (movesEl.textContent !== nextMoves) {
    movesEl.textContent = nextMoves;
    movesEl.classList.remove('pop');
    void movesEl.offsetWidth;
    movesEl.classList.add('pop');
  }
  const current = pieceById(selected);
  whoName.textContent = current ? current.name : '曹操';
  swatch.style.background = META[selected] ? META[selected].burst : '#d04538';
  renderBest();
  undoBtn.disabled = (mode !== 'play' && mode !== 'won') || history.length === 0 || animating;
  for (const button of padButtons) button.disabled = mode !== 'play';
  board.inert = mode !== 'play';
  board.classList.toggle('won', state.won);
  bezel.classList.toggle('won', state.won);
  exitTag.classList.toggle('open', exitOpen() && !state.won);
  exitText.textContent = state.won ? '已出' : '出口';
  drawChevrons();
  if (!sayTimer) say(statusText());
}

function hideVeil() {
  veil.hidden = true;
}

function showVeil(kind) {
  mode = kind === 'won' ? 'won' : 'intro';
  veil.hidden = false;
  veil.classList.toggle('won', kind === 'won');
  seal.hidden = kind !== 'won';
  if (kind === 'won') {
    let best = readBest();
    const record = !best || state.moves < best;
    if (record) {
      best = state.moves;
      writeBest(best);
    }
    resultEl.hidden = false;
    resultEl.querySelector('strong').textContent = String(state.moves);
    kicker.textContent = record ? '新紀錄' : '脫身';
    veilTitle.textContent = '出華容';
    veilCopy.textContent = '曹操已走到出口。';
    bestLine.textContent = `最佳 ${best} 步`;
    goBtn.textContent = '再走一局';
    veilHint.textContent = '';
  } else {
    const best = readBest();
    resultEl.hidden = true;
    kicker.textContent = '開匣';
    veilTitle.textContent = '華容道';
    veilCopy.textContent = '滑動木塊，讓出通路。把曹操移到底下中央的出口。';
    bestLine.textContent = best ? `最佳 ${best} 步` : '尚未破關';
    goBtn.textContent = '開局';
    veilHint.textContent = '拖動木塊，或點選後按方向鍵';
  }
  const card = veil.querySelector('.card');
  card.classList.remove('in');
  void card.offsetWidth;
  card.classList.add('in');
  goBtn.focus({ preventScroll: true });
  sync();
}

function reject(id, dx, dy) {
  const now = performance.now();
  if (now - rejectAt < 260) return;
  rejectAt = now;
  const el = els.get(id);
  if (!el) return;
  el.style.setProperty('--nudge-x', `${Math.sign(dx) * 7}px`);
  el.style.setProperty('--nudge-y', `${Math.sign(dy) * 7}px`);
  el.classList.remove('reject');
  void el.offsetWidth;
  el.classList.add('reject');
  play('block');
  say('這一步被擋住了', 700);
}

function afterMotion(el, token) {
  window.setTimeout(() => {
    if (token !== motionToken) return;
    animating = false;
    if (el) el.classList.remove('land');
    if (state.won) {
      showVeil('won');
      return;
    }
    sync();
    stepHeld();
    if (padHeld.on) commit(selected, padHeld.dx, padHeld.dy, 1);
  }, SLIDE_MS);
}

function commit(id, dx, dy, steps) {
  if (mode !== 'play' || animating || drag || steps < 1) return false;
  const before = state;
  let next = state;
  let done = 0;
  for (let i = 0; i < steps; i += 1) {
    const moved = move(next, id, dx, dy);
    if (moved === next) break;
    next = moved;
    done += 1;
  }
  if (!done) {
    reject(id, dx, dy);
    return false;
  }
  history.push(before);
  if (history.length > 500) history.shift();
  state = next;
  selected = id;
  animating = true;
  const token = ++motionToken;
  window.clearTimeout(sayTimer);
  sayTimer = 0;
  const el = els.get(id);
  el.classList.remove('reject', 'land');
  void el.offsetWidth;
  el.classList.add('land');
  placeAll(true);
  const at = centerOf(pieceById(id));
  if (next.won) {
    burst(at.x, at.y, '#f0d7a4', 28, 0.34);
    burst(at.x, at.y, META[id].burst, 22, 0.26);
    board.classList.add('flash');
    bezel.classList.remove('shake');
    void bezel.offsetWidth;
    bezel.classList.add('shake');
    play('win');
  } else {
    burst(at.x, at.y, META[id].burst, 8 + done * 3, 0.12 + done * 0.03);
    play('slide');
  }
  sync();
  afterMotion(el, token);
  return true;
}

function undo() {
  if (animating || drag || !history.length) return;
  if (mode === 'won') {
    mode = 'play';
    hideVeil();
    board.classList.remove('flash');
    bezel.classList.remove('shake');
  }
  if (mode !== 'play') return;
  state = history.pop();
  animating = true;
  const token = ++motionToken;
  window.clearTimeout(sayTimer);
  sayTimer = 0;
  placeAll(true);
  play('undo');
  const at = centerOf(pieceById(selected));
  burst(at.x, at.y, '#e6c98a', 8, 0.08);
  sync();
  afterMotion(els.get(selected), token);
}

function reset(intoPlay) {
  state = classic();
  history.length = 0;
  selected = 'cao';
  motionToken += 1;
  animating = false;
  drag = null;
  held.length = 0;
  padHeld.on = false;
  ghost.hidden = true;
  shadow.hidden = true;
  board.classList.remove('flash');
  bezel.classList.remove('shake');
  for (const button of padButtons) button.classList.remove('down');
  placeAll(false);
  if (intoPlay) {
    mode = 'play';
    hideVeil();
    play('start');
    sync();
  } else {
    showVeil('intro');
    play('ui');
  }
}

function begin() {
  unlock();
  if (mode === 'play') return;
  if (mode === 'won') {
    reset(true);
    return;
  }
  mode = 'play';
  hideVeil();
  play('start');
  sync();
}

function stepHeld() {
  if (mode !== 'play' || animating || drag || !held.length) return;
  const key = held[held.length - 1];
  const dir = ARROW[key];
  if (!dir) return;
  commit(selected, dir[0], dir[1], 1);
}

function showGhost(piece) {
  ghost.hidden = false;
  ghost.className = `ghost ${META[piece.id].klass}`;
  ghost.textContent = piece.name;
  apply(ghost, piece.x, piece.y, piece.w, piece.h);
}

function onDown(event) {
  if (mode !== 'play' || animating || drag || event.button !== 0) return;
  event.preventDefault();
  unlock();
  const id = event.currentTarget.dataset.id;
  selected = id;
  swallowClick = true;
  drag = {
    id,
    pointer: event.pointerId,
    x0: event.clientX,
    y0: event.clientY,
    axis: null,
    moved: false,
    pos: 0,
    neg: 0,
    raw: 0,
  };
  try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer already released */ }
  sync();
}

function onMove(event) {
  if (!drag || event.pointerId !== drag.pointer) return;
  const dx = event.clientX - drag.x0;
  const dy = event.clientY - drag.y0;
  if (!drag.axis) {
    if (Math.hypot(dx, dy) < 8) return;
    drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    drag.moved = true;
    if (drag.axis === 'x') {
      drag.pos = travel(drag.id, 1, 0);
      drag.neg = travel(drag.id, -1, 0);
    } else {
      drag.pos = travel(drag.id, 0, 1);
      drag.neg = travel(drag.id, 0, -1);
    }
    els.get(drag.id).classList.add('dragging');
    showGhost(pieceById(drag.id));
    drawChevrons();
  }
  if (!cellW || !cellH) return;
  const raw = drag.axis === 'x' ? dx / cellW : dy / cellH;
  drag.raw = raw;
  const { shown, steps } = axisDelta(raw, drag.neg, drag.pos);
  const piece = pieceById(drag.id);
  const x = piece.x + (drag.axis === 'x' ? shown : 0);
  const y = piece.y + (drag.axis === 'y' ? shown : 0);
  apply(els.get(drag.id), x, y, piece.w, piece.h);
  if (steps) {
    shadow.hidden = false;
    apply(
      shadow,
      piece.x + (drag.axis === 'x' ? steps : 0),
      piece.y + (drag.axis === 'y' ? steps : 0),
      piece.w,
      piece.h,
    );
  } else {
    shadow.hidden = true;
  }
}

function onUp(event) {
  if (!drag || event.pointerId !== drag.pointer) return;
  const d = drag;
  const el = els.get(d.id);
  el.classList.remove('dragging');
  ghost.hidden = true;
  shadow.hidden = true;
  drag = null;
  window.setTimeout(() => {
    swallowClick = false;
  }, 0);
  if (!d.moved) {
    const ways = options(state, d.id);
    selected = d.id;
    if (ways.length === 1) commit(d.id, ways[0][0], ways[0][1], 1);
    else {
      play('select');
      sync();
    }
    return;
  }
  const { steps } = axisDelta(d.raw, d.neg, d.pos);
  void el.offsetWidth;
  if (!steps) {
    placeAll(true);
    if (d.neg + d.pos === 0) {
      const dx = d.axis === 'x' ? Math.sign(d.raw) || 1 : 0;
      const dy = d.axis === 'y' ? Math.sign(d.raw) || 1 : 0;
      reject(d.id, dx, dy);
    } else sync();
    return;
  }
  const dx = d.axis === 'x' ? Math.sign(steps) : 0;
  const dy = d.axis === 'y' ? Math.sign(steps) : 0;
  commit(d.id, dx, dy, Math.abs(steps));
}

function onClick(event) {
  if (swallowClick) {
    swallowClick = false;
    return;
  }
  const id = event.currentTarget.dataset.id;
  const ways = options(state, id);
  selected = id;
  unlock();
  if (ways.length === 1) commit(id, ways[0][0], ways[0][1], 1);
  else {
    play('select');
    sync();
  }
}

function buildPieces() {
  for (const piece of classic().pieces) {
    const meta = META[piece.id];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `piece ${meta.klass}`;
    button.dataset.id = piece.id;
    const role = meta.role ? `<span class="role">${meta.role}</span>` : '';
    button.innerHTML = `<span class="face"><span class="name">${piece.name}</span>${role}</span>`;
    button.addEventListener('pointerdown', onDown);
    button.addEventListener('pointermove', onMove);
    button.addEventListener('pointerup', onUp);
    button.addEventListener('pointercancel', onUp);
    button.addEventListener('click', onClick);
    board.append(button);
    els.set(piece.id, button);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(34, lastFrame ? now - lastFrame : 16);
  lastFrame = now;
  const w = board.clientWidth;
  const h = board.clientHeight;
  if (!w || !h) return;
  dctx.clearRect(0, 0, w, h);
  if (!REDUCE) {
    for (const mote of motes) {
      mote.y -= mote.s * dt;
      if (mote.y < -0.02) mote.y = 1.02;
      dctx.globalAlpha = mote.a * (0.65 + 0.35 * Math.sin(now / 700 + mote.p));
      dctx.fillStyle = '#f0e2c4';
      dctx.beginPath();
      dctx.arc(mote.x * w, mote.y * h, mote.r, 0, Math.PI * 2);
      dctx.fill();
    }
  }
  for (let i = sparks.length - 1; i >= 0; i -= 1) {
    const spark = sparks[i];
    spark.life -= dt;
    if (spark.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.vy += 0.00035 * dt;
    spark.rot += spark.vr * dt;
    dctx.save();
    dctx.globalAlpha = Math.max(0, spark.life / spark.max);
    dctx.translate(spark.x, spark.y);
    dctx.rotate(spark.rot);
    dctx.fillStyle = spark.color;
    dctx.fillRect(-spark.w / 2, -spark.h / 2, spark.w, spark.h);
    dctx.restore();
  }
  dctx.globalAlpha = 1;
}

let padFromPointer = false;
for (const button of padButtons) {
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || mode !== 'play') return;
    event.preventDefault();
    padFromPointer = true;
    button.classList.add('down');
    try { button.setPointerCapture(event.pointerId); } catch { /* already captured */ }
    const [dx, dy] = button.dataset.dir.split(',').map(Number);
    padHeld = { on: true, dx, dy };
    unlock();
    commit(selected, dx, dy, 1);
  });
  const end = () => {
    button.classList.remove('down');
    padHeld.on = false;
    window.setTimeout(() => {
      padFromPointer = false;
    }, 0);
  };
  button.addEventListener('pointerup', end);
  button.addEventListener('pointercancel', end);
  button.addEventListener('click', (event) => {
    if (padFromPointer) {
      padFromPointer = false;
      event.preventDefault();
      return;
    }
    const [dx, dy] = button.dataset.dir.split(',').map(Number);
    unlock();
    commit(selected, dx, dy, 1);
  });
}

undoBtn.addEventListener('click', () => {
  unlock();
  undo();
});

resetBtn.addEventListener('click', () => {
  unlock();
  reset(false);
});

muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  renderMute();
});

goBtn.addEventListener('click', () => begin());

window.addEventListener('keydown', (event) => {
  if (event.key in ARROW) {
    event.preventDefault();
    if (mode !== 'play' || event.repeat) return;
    if (!held.includes(event.key)) held.push(event.key);
    stepHeld();
    return;
  }
  if (event.key === 'Enter' && mode !== 'play') {
    event.preventDefault();
    begin();
    return;
  }
  if (event.repeat) return;
  if (event.key === 'z' || event.key === 'Z') {
    event.preventDefault();
    undo();
  } else if (event.key === 'm' || event.key === 'M') {
    setMuted(!isMuted());
    renderMute();
  } else if (event.key === 'r' || event.key === 'R') {
    unlock();
    reset(false);
  }
});

window.addEventListener('keyup', (event) => {
  const index = held.indexOf(event.key);
  if (index >= 0) held.splice(index, 1);
});

window.addEventListener('blur', () => {
  held.length = 0;
  padHeld.on = false;
  for (const button of padButtons) button.classList.remove('down');
});

new ResizeObserver(() => {
  sizeCanvas();
  placeAll(false);
  drawChevrons();
}).observe(board);

buildPieces();
renderMute();
metrics();
sizeCanvas();
placeAll(false);
showVeil('intro');
requestAnimationFrame(() => {
  sizeCanvas();
  placeAll(false);
  drawChevrons();
  frame(performance.now());
});
