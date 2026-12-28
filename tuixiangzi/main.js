import {
  LEVELS,
  boxAt,
  cloneState,
  cornerDeadlock,
  isWall,
  key,
  loadLevel,
  onGoal,
  placedCount,
  tryMove,
  walkPath,
} from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const STEP_MS = REDUCE ? 0 : 140;
const BEST_KEY = 'tuixiangzi-best';
const CLEAR_KEY = 'tuixiangzi-clear';

const ARROW = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  a: [-1, 0], A: [-1, 0], d: [1, 0], D: [1, 0],
  w: [0, -1], W: [0, -1], s: [0, 1], S: [0, 1],
};

const KEEPER_SVG = `
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="22" r="9" fill="#fff4e4"/>
    <path d="M18 50c2-12 8-16 14-16s12 4 14 16" fill="#fff4e4"/>
    <path d="M20 20c2-8 22-8 24 0" fill="#f0d7a4"/>
  </svg>
`;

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
const placedEl = document.querySelector('#placed');
const levelNameEl = document.querySelector('#levelName');
const dockText = document.querySelector('#dockText');
const levelsEl = document.querySelector('#levels');
const undoBtn = document.querySelector('#undo');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const padButtons = [...document.querySelectorAll('.pad button')];

const history = [];
const held = [];
const sparks = [];
const crateEls = [];
const goalEls = [];
let keeperEl = null;

const motes = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 37) % 100) / 100,
  y: ((i * 53) % 100) / 100,
  r: 0.6 + (i % 5) * 0.28,
  s: 0.000045 + (i % 4) * 0.00002,
  a: 0.1 + (i % 3) * 0.07,
  p: i * 0.7,
}));

let levelIndex = 0;
let state = loadLevel(0);
let mode = 'intro';
let animating = false;
let walkQueue = [];
let padHeld = { on: false, dx: 0, dy: 0 };
let cell = 0;
let originX = 0;
let originY = 0;
let sayTimer = 0;
let rejectAt = 0;
let lastFrame = 0;
let motionToken = 0;
let swipe = null;

function readJson(storeKey, fallback) {
  try {
    const raw = localStorage.getItem(storeKey);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(storeKey, value) {
  try {
    localStorage.setItem(storeKey, JSON.stringify(value));
  } catch {
    /* ignore private-mode storage */
  }
}

function bestMap() {
  const data = readJson(BEST_KEY, {});
  return data && typeof data === 'object' ? data : {};
}

function clearSet() {
  const data = readJson(CLEAR_KEY, []);
  return new Set(Array.isArray(data) ? data : []);
}

function layoutBoard() {
  const frame = board.parentElement;
  const avail = Math.max(0, frame?.clientWidth || 0);
  if (!avail || !state) return;
  const ratio = state.width / state.height;
  const maxH = Math.min(window.innerHeight * 0.68, 520);
  let width = Math.min(avail, maxH * ratio);
  let height = (width * state.height) / state.width;
  const overlayOpen = !veil.hidden;
  const minH = Math.min(Math.max(268, window.innerHeight * 0.4), 332);
  if (overlayOpen && height < minH) height = minH;
  const capH = Math.min(window.innerHeight * 0.62, 560);
  if (height > capH) {
    height = capH;
    width = Math.min(avail, height * ratio);
  }
  board.style.width = `${Math.round(width)}px`;
  board.style.height = `${Math.round(height)}px`;
}

function metrics() {
  const w = board.clientWidth;
  const h = board.clientHeight;
  if (w < 8 || h < 8) return false;
  cell = Math.floor(Math.min(w / state.width, h / state.height));
  originX = Math.floor((w - cell * state.width) / 2);
  originY = Math.floor((h - cell * state.height) / 2);
  return cell > 4;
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

function place(el, x, y, inset) {
  const pad = inset ?? Math.max(2, Math.round(cell * 0.08));
  const size = Math.max(8, cell - pad * 2);
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  const tx = originX + x * cell + pad;
  const ty = originY + y * cell + pad;
  el.style.setProperty('--tx', `${tx}px`);
  el.style.setProperty('--ty', `${ty}px`);
  el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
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

function centerOf(x, y) {
  return {
    x: originX + (x + 0.5) * cell,
    y: originY + (y + 0.5) * cell,
  };
}

function statusText() {
  if (mode === 'intro') return '把木箱推到金印上。只能推，不能拉。';
  if (mode === 'won' || state.won) return `${state.name}入庫，共 ${state.moves} 步。`;
  if (cornerDeadlock(state)) return '有箱子卡在牆角，撤銷或重開。';
  return `已走 ${state.moves} 步，推動 ${state.pushes} 次。`;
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

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function renderLevels() {
  const cleared = clearSet();
  levelsEl.replaceChildren();
  LEVELS.forEach((level, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(index + 1);
    button.title = level.name;
    button.setAttribute('aria-label', `第 ${index + 1} 關 ${level.name}`);
    button.classList.toggle('on', index === levelIndex);
    button.classList.toggle('done', cleared.has(index));
    button.addEventListener('click', () => {
      unlock();
      startLevel(index, mode === 'play' || mode === 'won');
    });
    levelsEl.append(button);
  });
}

function bump(el, value) {
  if (el.textContent === value) return;
  el.textContent = value;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function paintPieces(animate) {
  if (!metrics()) return;
  board.classList.toggle('instant', !animate || REDUCE);
  place(keeperEl, state.player.x, state.player.y, Math.max(4, Math.round(cell * 0.16)));
  state.boxes.forEach((box, index) => {
    const el = crateEls[index];
    place(el, box.x, box.y);
    el.classList.toggle('placed', onGoal(state, box.x, box.y));
    el.classList.toggle('stuck', !onGoal(state, box.x, box.y) && cornerDeadlock({
      ...state,
      boxes: [box],
    }));
  });
  goalEls.forEach((el) => {
    const [x, y] = el.dataset.pos.split(',').map(Number);
    el.classList.toggle('filled', boxAt(state, x, y) >= 0);
  });
  if (!animate || REDUCE) {
    void board.offsetWidth;
    board.classList.remove('instant');
  }
}

function buildBoard() {
  board.replaceChildren();
  crateEls.length = 0;
  goalEls.length = 0;
  for (let y = 0; y < state.height; y += 1) {
    for (let x = 0; x < state.width; x += 1) {
      const tile = document.createElement('div');
      const wall = state.walls.has(key(x, y));
      tile.className = `cell ${wall ? 'wall' : 'floor'}`;
      board.append(tile);
      tile.dataset.x = String(x);
      tile.dataset.y = String(y);
    }
  }
  for (const goal of state.goals) {
    const [x, y] = goal.split(',').map(Number);
    const mark = document.createElement('div');
    mark.className = 'goal';
    mark.dataset.pos = goal;
    mark.innerHTML = '<i></i>';
    board.append(mark);
    goalEls.push(mark);
    place(mark, x, y, 0);
  }
  state.boxes.forEach((_, index) => {
    const crate = document.createElement('div');
    crate.className = 'crate';
    crate.dataset.index = String(index);
    board.append(crate);
    crateEls.push(crate);
  });
  keeperEl = document.createElement('div');
  keeperEl.className = 'keeper';
  keeperEl.innerHTML = KEEPER_SVG;
  keeperEl.setAttribute('aria-label', '倉丁');
  board.append(keeperEl);
  metrics();
  for (let y = 0; y < state.height; y += 1) {
    for (let x = 0; x < state.width; x += 1) {
      const tile = board.querySelector(`.cell[data-x="${x}"][data-y="${y}"]`);
      if (tile) place(tile, x, y, state.walls.has(key(x, y)) ? 1 : 0);
    }
  }
  goalEls.forEach((el) => {
    const [x, y] = el.dataset.pos.split(',').map(Number);
    place(el, x, y, 0);
  });
  paintPieces(false);
}

function sync() {
  bump(movesEl, String(state.moves));
  placedEl.textContent = `${placedCount(state)}/${state.boxes.length}`;
  levelNameEl.textContent = state.name;
  undoBtn.disabled = (mode !== 'play' && mode !== 'won') || history.length === 0 || animating;
  for (const button of padButtons) button.disabled = mode !== 'play';
  board.inert = mode !== 'play';
  bezel.classList.toggle('won', state.won);
  dockText.textContent = state.won ? '已齊' : '金印';
  renderLevels();
  if (!sayTimer) say(statusText());
}

function hideVeil() {
  veil.hidden = true;
  layoutBoard();
  sizeCanvas();
  buildBoard();
}

function showVeil(kind) {
  mode = kind === 'won' ? 'won' : 'intro';
  veil.hidden = false;
  veil.classList.toggle('won', kind === 'won');
  seal.hidden = kind !== 'won';
  const best = bestMap()[levelIndex];
  if (kind === 'won') {
    resultEl.hidden = false;
    resultEl.querySelector('strong').textContent = String(state.moves);
    const record = !best || state.moves < best;
    kicker.textContent = record ? '新紀錄' : '入庫';
    veilTitle.textContent = levelIndex === LEVELS.length - 1 && clearSet().size >= LEVELS.length ? '封倉' : '箱齊';
    veilCopy.textContent = `${state.name}的木箱都已上金印。`;
    bestLine.textContent = `最佳 ${bestMap()[levelIndex] || state.moves} 步`;
    goBtn.textContent = levelIndex < LEVELS.length - 1 ? '下一關' : '再走一局';
    veilHint.textContent = '';
  } else {
    resultEl.hidden = true;
    kicker.textContent = '開倉';
    veilTitle.textContent = '推箱子';
    veilCopy.textContent = '把木箱推到金印上。只能推，不能拉。';
    bestLine.textContent = best ? `本關最佳 ${best} 步` : `${state.name} · 尚未入庫`;
    goBtn.textContent = '開局';
    veilHint.textContent = '方向鍵、滑動，或點地板走路。點相鄰木箱推動';
  }
  const card = veil.querySelector('.card');
  card.classList.remove('in');
  void card.offsetWidth;
  card.classList.add('in');
  goBtn.focus({ preventScroll: true });
  layoutBoard();
  sizeCanvas();
  buildBoard();
  sync();
}

function reject(dx, dy) {
  const now = performance.now();
  if (now - rejectAt < 220) return;
  rejectAt = now;
  play('block');
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  say(isWall(state, nx, ny) ? '前面是牆' : '這一步推不過去', 700);
  bezel.classList.remove('shake');
  void bezel.offsetWidth;
  if (!REDUCE) bezel.classList.add('shake');
  void dx;
  void dy;
}

function afterMotion(token) {
  window.setTimeout(() => {
    if (token !== motionToken) return;
    animating = false;
    crateEls.forEach((el) => el.classList.remove('land'));
    if (state.won) {
      finishWin();
      return;
    }
    sync();
    if (walkQueue.length) {
      const [dx, dy] = walkQueue.shift();
      commit(dx, dy, true);
      return;
    }
    stepHeld();
    if (padHeld.on) commit(padHeld.dx, padHeld.dy);
  }, STEP_MS);
}

function finishWin() {
  const best = bestMap();
  if (!best[levelIndex] || state.moves < best[levelIndex]) {
    best[levelIndex] = state.moves;
    writeJson(BEST_KEY, best);
  }
  const cleared = clearSet();
  cleared.add(levelIndex);
  writeJson(CLEAR_KEY, [...cleared]);
  const at = centerOf(state.player.x, state.player.y);
  burst(at.x, at.y, '#f0d7a4', 28, 0.34);
  burst(at.x, at.y, '#d04538', 18, 0.24);
  board.classList.add('flash');
  play('win');
  showVeil('won');
}

function commit(dx, dy, walking) {
  if (mode !== 'play' || animating) return false;
  if (!walking) walkQueue = [];
  const before = cloneState(state);
  const result = tryMove(state, dx, dy);
  if (!result.moved) {
    reject(dx, dy);
    return false;
  }
  history.push(before);
  if (history.length > 800) history.shift();
  const wasPlaced = result.pushed && onGoal(before, result.from.x, result.from.y);
  state = result.state;
  animating = true;
  const token = ++motionToken;
  window.clearTimeout(sayTimer);
  sayTimer = 0;
  paintPieces(true);
  const at = centerOf(state.player.x, state.player.y);
  if (result.pushed) {
    const crate = crateEls[result.box];
    crate.classList.remove('land');
    void crate.offsetWidth;
    crate.classList.add('land');
    burst(at.x, at.y, '#e6c98a', 10, 0.14);
    play('push');
    if (onGoal(state, result.to.x, result.to.y) && !wasPlaced) {
      const goal = centerOf(result.to.x, result.to.y);
      burst(goal.x, goal.y, '#f0d7a4', 16, 0.2);
      play('place');
    }
  } else {
    play('step');
  }
  sync();
  afterMotion(token);
  return true;
}

function undo() {
  if (animating || !history.length) return;
  walkQueue = [];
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
  paintPieces(true);
  play('undo');
  const at = centerOf(state.player.x, state.player.y);
  burst(at.x, at.y, '#e6c98a', 8, 0.08);
  sync();
  afterMotion(token);
}

function startLevel(index, intoPlay) {
  levelIndex = index;
  state = loadLevel(index);
  history.length = 0;
  walkQueue = [];
  motionToken += 1;
  animating = false;
  padHeld.on = false;
  board.style.setProperty('--board-w', String(state.width));
  board.style.setProperty('--board-h', String(state.height));
  board.style.setProperty('--board-ratio', String(state.width / state.height));
  board.classList.remove('flash');
  bezel.classList.remove('shake');
  for (const button of padButtons) button.classList.remove('held');
  layoutBoard();
  buildBoard();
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

function reset(intoPlay) {
  startLevel(levelIndex, intoPlay);
}

function begin() {
  unlock();
  if (mode === 'play') return;
  if (mode === 'won') {
    if (levelIndex < LEVELS.length - 1) startLevel(levelIndex + 1, true);
    else startLevel(0, true);
    return;
  }
  mode = 'play';
  hideVeil();
  play('start');
  sync();
}

function stepHeld() {
  if (mode !== 'play' || animating || !held.length) return;
  const dir = ARROW[held[held.length - 1]];
  if (!dir) return;
  commit(dir[0], dir[1]);
}

function cellFromEvent(event) {
  const rect = board.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left - originX) / cell);
  const y = Math.floor((event.clientY - rect.top - originY) / cell);
  if (x < 0 || y < 0 || x >= state.width || y >= state.height) return null;
  return { x, y };
}

function clickCell(x, y) {
  if (mode !== 'play' || animating) return;
  unlock();
  const hit = boxAt(state, x, y);
  if (hit >= 0) {
    const dx = x - state.player.x;
    const dy = y - state.player.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      commit(dx, dy);
      return;
    }
    const stand = [
      [x - 1, y, 1, 0],
      [x + 1, y, -1, 0],
      [x, y - 1, 0, 1],
      [x, y + 1, 0, -1],
    ];
    let best = null;
    for (const [sx, sy, px, py] of stand) {
      const path = walkPath(state, sx, sy);
      if (!path) continue;
      const destX = x + px;
      const destY = y + py;
      if (state.walls.has(key(destX, destY)) || boxAt(state, destX, destY) >= 0) continue;
      if (!best || path.length < best.path.length) best = { path, px, py };
    }
    if (best) {
      walkQueue = best.path.slice();
      const step = walkQueue.shift();
      if (step) commit(step[0], step[1], true);
      else say('走到箱子旁邊，再推向空位', 900);
      return;
    }
    say('走不到這只箱子旁邊', 800);
    return;
  }
  const path = walkPath(state, x, y);
  if (!path) {
    say('這裡走不過去', 700);
    return;
  }
  if (!path.length) return;
  walkQueue = path.slice(1);
  commit(path[0][0], path[0][1], true);
}

function onBoardDown(event) {
  if (mode !== 'play' || event.button !== 0) return;
  swipe = { x: event.clientX, y: event.clientY, id: event.pointerId };
}

function onBoardUp(event) {
  if (!swipe || event.pointerId !== swipe.id) return;
  const dx = event.clientX - swipe.x;
  const dy = event.clientY - swipe.y;
  swipe = null;
  if (Math.hypot(dx, dy) >= 24) {
    if (Math.abs(dx) > Math.abs(dy)) commit(Math.sign(dx), 0);
    else commit(0, Math.sign(dy));
    return;
  }
  const cellPos = cellFromEvent(event);
  if (cellPos) clickCell(cellPos.x, cellPos.y);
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
    button.classList.add('held');
    try { button.setPointerCapture(event.pointerId); } catch { /* already captured */ }
    const [dx, dy] = button.dataset.dir.split(',').map(Number);
    padHeld = { on: true, dx, dy };
    unlock();
    commit(dx, dy);
  });
  const end = () => {
    button.classList.remove('held');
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
    commit(dx, dy);
  });
}

board.addEventListener('pointerdown', onBoardDown);
board.addEventListener('pointerup', onBoardUp);
board.addEventListener('pointercancel', () => {
  swipe = null;
});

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
  swipe = null;
  for (const button of padButtons) button.classList.remove('held');
});

new ResizeObserver(() => {
  layoutBoard();
  sizeCanvas();
  if (!state) return;
  metrics();
  for (let y = 0; y < state.height; y += 1) {
    for (let x = 0; x < state.width; x += 1) {
      const tile = board.querySelector(`.cell[data-x="${x}"][data-y="${y}"]`);
      if (tile) place(tile, x, y, state.walls.has(key(x, y)) ? 1 : 0);
    }
  }
  goalEls.forEach((el) => {
    const [x, y] = el.dataset.pos.split(',').map(Number);
    place(el, x, y, 0);
  });
  paintPieces(false);
}).observe(board.parentElement);

renderMute();
startLevel(0, false);
layoutBoard();
sizeCanvas();
requestAnimationFrame(() => {
  layoutBoard();
  sizeCanvas();
  buildBoard();
  frame(performance.now());
});
