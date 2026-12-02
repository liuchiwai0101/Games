import { HEIGHT, WIDTH, createMatch, launch, movePaddle, step } from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';
import { GLAZE_COLORS, drawFrame } from './draw.js';

const CAP = 16;
const canvas = document.querySelector('#view');
const ctx = canvas.getContext('2d');
const scoreEl = document.querySelector('#score');
const livesEl = document.querySelector('#lives');
const levelEl = document.querySelector('#level');
const speedEl = document.querySelector('#speed');
const speedStat = document.querySelector('#speedStat');
const speedFill = document.querySelector('#speedbar');
const baseMark = document.querySelector('#basemark');
const scoreStat = document.querySelector('#scoreStat');
const veil = document.querySelector('#veil');
const seal = document.querySelector('#seal');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const serveBtn = document.querySelector('#serve');
const bannerEl = document.querySelector('#banner');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const pauseBtn = document.querySelector('#pause');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const keys = { left: false, right: false };
const touch = { left: false, right: false };

const fx = {
  particles: [],
  ripples: [],
  floaters: [],
  ghosts: [],
  trail: [],
  flashes: [],
  shake: 0,
  hitStop: 0,
  flash: 0,
  hurt: 0,
  paddle: 0,
  impact: 0,
  time: 0,
  reduce,
};

let state = createMatch();
let mode = '';
let combo = 0;
let comboLeft = 0;
let capTold = false;
let lastSpeed = speedOf(state.ball);
let lastScore = 0;
let primed = false;
let pointing = false;
let gesture = null;
let bannerUntil = 0;
let lastFrame = 0;

function speedOf(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

function baseSpeed(level) {
  return Math.hypot(3.2 + (level - 1) * 0.2, 3.8 + (level - 1) * 0.25);
}

function snap(current) {
  return {
    score: current.score,
    lives: current.lives,
    level: current.level,
    vx: current.ball.vx,
    vy: current.ball.vy,
    x: current.ball.x,
    y: current.ball.y,
    hp: current.bricks.map((brick) => brick.hp),
    bricks: current.bricks,
  };
}

function burst(x, y, color, count, power) {
  const n = reduce ? Math.min(4, count) : count;
  for (let i = 0; i < n; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const force = power * (0.45 + Math.random() * 0.9) * 0.085;
    fx.particles.push({
      x,
      y,
      vx: Math.cos(angle) * force,
      vy: Math.sin(angle) * force - 0.05,
      life: 520 + Math.random() * 280,
      max: 800,
      color,
      w: 6 + Math.random() * 8,
      h: 4 + Math.random() * 8,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.012,
      kind: Math.random() > 0.4 ? 'shard' : 'spark',
    });
  }
  if (fx.particles.length > 420) fx.particles.splice(0, fx.particles.length - 420);
}

function ripple(x, y, color) {
  fx.ripples.push({ x, y, radius: 6, life: 320, max: 320, color });
}

function floater(x, y, text, color) {
  fx.floaters.push({ x, y, text, color, life: 760, max: 760 });
}

function banner(text, hot) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('hot', hot);
  bannerUntil = performance.now() + 760;
}

function bump(el) {
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function renderLives(count) {
  livesEl.replaceChildren();
  for (let i = 0; i < 3; i += 1) {
    const pip = document.createElement('i');
    pip.className = i < count ? 'on' : 'off';
    livesEl.append(pip);
  }
  livesEl.setAttribute('aria-label', `${count} 條命`);
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function renderVeil() {
  const playing = mode === 'play';
  veil.hidden = playing;
  veil.classList.toggle('lost', mode === 'lost');
  veil.classList.toggle('pause', mode === 'pause');
  seal.hidden = mode !== 'lost';
  const resultScore = document.querySelector('#resultScore');
  if (mode === 'lost') {
    resultScore.hidden = false;
    resultScore.querySelector('strong').textContent = String(state.score);
    resultScore.querySelector('span').textContent = '分數';
  } else if (mode === 'next') {
    resultScore.hidden = false;
    resultScore.querySelector('strong').textContent = '+50';
    resultScore.querySelector('span').textContent = '過關';
  } else {
    resultScore.hidden = true;
  }
  const card = veil.querySelector('.card');
  if (!playing) {
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
  }
  const view = veilCopyFor(mode);
  if (!playing) {
    kicker.textContent = view.kicker;
    veilTitle.textContent = view.title;
    veilCopy.textContent = view.copy;
    serveBtn.textContent = view.cta;
    veilHint.textContent = view.hint;
  }
  statusEl.textContent = view.status;
  pauseBtn.textContent = mode === 'pause' ? '繼續' : '暫停';
  pauseBtn.disabled = Boolean(state.held || state.lost);
  if (mode !== 'play') bannerEl.hidden = true;
}

function veilCopyFor(next) {
  if (next === 'retry') {
    return {
      kicker: '失手',
      title: '再接一球',
      copy: `還有 ${state.lives} 條命。下一球回到這一層的起始速度。`,
      cta: '發球',
      hint: '空白鍵，或點底板',
      status: '下一球回到本層起始速度',
      live: `失手。還有 ${state.lives} 條命。下一球回到這一層的起始速度。`,
    };
  }
  if (next === 'next') {
    return {
      kicker: '過關',
      title: `第 ${state.level} 層`,
      copy: '加 50 分。球速回到這一層的起始速度。',
      cta: '發球',
      hint: '先把底板移到想接的位置',
      status: '過關，球速重新開始',
      live: `過關。進入第 ${state.level} 層。球速回到這一層的起始速度。`,
    };
  }
  if (next === 'lost') {
    return {
      kicker: '終局',
      title: '彈珠落地',
      copy: `打到第 ${state.level} 層。`,
      cta: '再來一局',
      hint: '按 R 也可以重開',
      status: '這局結束了',
      live: `終局。分數 ${state.score}，第 ${state.level} 層。`,
    };
  }
  if (next === 'pause') {
    return {
      kicker: '暫停',
      title: '先停一下',
      copy: '球停在原地，這一段加快的速度也還在。',
      cta: '繼續',
      hint: '按 P 或 Esc 繼續',
      status: '已暫停',
      live: '已暫停。',
    };
  }
  if (next === 'play') {
    return {
      status: '每破一塊磚，速度加一成',
      live: '開始。每破一塊磚，球速加快一成。',
    };
  }
  return {
    kicker: '開球',
    title: '破磚',
    copy: '接住彈珠，把磚打完。每破一塊，球速加一成，接球也不會放慢，上限 16。',
    cta: '發球',
    hint: '拖動底板，或按 ← →',
    status: '按發球開始',
    live: '開球。每破一塊磚，球速加快一成，上限 16。失手之後，下一球回到這一層的起始速度。',
  };
}

function setMode(next) {
  const changed = mode !== next;
  mode = next;
  renderVeil();
  if (changed) liveEl.textContent = veilCopyFor(next).live;
  if (changed && next !== 'play') serveBtn.focus({ preventScroll: true });
  if (changed && next === 'play') canvas.focus({ preventScroll: true });
}

function clearFx() {
  fx.particles.length = 0;
  fx.ripples.length = 0;
  fx.floaters.length = 0;
  fx.ghosts.length = 0;
  fx.trail.length = 0;
  fx.flashes.length = 0;
  fx.hitStop = 0;
  fx.shake = 0;
  fx.flash = 0;
  fx.hurt = 0;
  fx.paddle = 0;
  fx.impact = 0;
  bannerEl.hidden = true;
}

function resetMatch() {
  state = createMatch();
  combo = 0;
  comboLeft = 0;
  capTold = false;
  lastSpeed = speedOf(state.ball);
  lastScore = 0;
  primed = false;
  clearFx();
  setMode('ready');
}

function serve() {
  if (state.lost || mode === 'pause' || mode === 'lost') return;
  unlock();
  const next = launch(state);
  if (next === state) return;
  state = next;
  play('serve');
  setMode('play');
}

function brickJuice(brick, prev, next, announce) {
  const color = GLAZE_COLORS[brick.tone % GLAZE_COLORS.length];
  const cx = brick.x + brick.w / 2;
  const cy = brick.y + brick.h / 2;
  burst(cx, cy, color, 64, 6.4);
  for (let i = 0; i < 14; i += 1) {
    fx.particles.push({
      x: cx,
      y: cy,
      vx: (Math.random() - 0.5) * 0.46,
      vy: -0.08 - Math.random() * 0.32,
      life: 620 + Math.random() * 200,
      max: 820,
      color,
      w: 12 + Math.random() * 14,
      h: 5 + Math.random() * 7,
      rot: Math.random() * 4,
      vr: (Math.random() - 0.5) * 0.012,
      kind: 'shard',
    });
  }
  ripple(cx, cy, color);
  fx.flashes.push({ x: cx, y: cy, life: 240, max: 240, radius: 78, color });
  fx.ghosts.push({ x: brick.x, y: brick.y, w: brick.w, h: brick.h, tone: brick.tone, life: 220, max: 220 });
  floater(cx, brick.y - 4, '+10', '#fff8ea');
  if (!reduce) {
    fx.shake = Math.max(fx.shake, 18);
    fx.hitStop = 110;
  }
  fx.flash = 1;
  fx.impact = 1;
  combo += 1;
  comboLeft = 850;
  if (combo >= 2) floater(cx, brick.y - 26, `${combo} 連`, '#ffe7b0');
  const before = Math.hypot(prev.vx, prev.vy);
  const after = speedOf(next.ball);
  if (announce && after >= CAP - 0.05 && !capTold) {
    capTold = true;
    banner('速度上限', true);
    play('cap');
    liveEl.textContent = '球速已經到上限 16。';
  } else if (announce && after > before + 0.04) {
    banner('加速 ×1.1', false);
    play('brick', after);
  } else {
    play('brick', after);
  }
}

function findBroke(prev, next) {
  if (next.level !== prev.level) return prev.bricks.find((brick) => brick.hp) || null;
  for (let i = 0; i < prev.hp.length; i += 1) {
    if (prev.hp[i] && next.bricks[i] && !next.bricks[i].hp) return prev.bricks[i];
  }
  return null;
}

function react(prev, next) {
  if (next.lives < prev.lives) {
    const broke = findBroke(prev, next);
    if (broke) brickJuice(broke, prev, next, false);
    fx.hurt = 1;
    if (!reduce) fx.shake = Math.max(fx.shake, 12);
    burst(prev.x, Math.min(prev.y, HEIGHT - 12), '#ffb1a4', 22, 4);
    play(next.lost ? 'over' : 'life');
    combo = 0;
    capTold = false;
    fx.trail.length = 0;
    setMode(next.lost ? 'lost' : 'retry');
    return;
  }
  if (next.level !== prev.level) {
    const broke = findBroke(prev, next);
    if (broke) brickJuice(broke, prev, next, false);
    fx.flash = 1;
    if (!reduce) fx.shake = Math.max(fx.shake, 7);
    floater(WIDTH / 2, HEIGHT * 0.4, '+50', '#ffe7b0');
    play('level');
    combo = 0;
    capTold = false;
    fx.trail.length = 0;
    setMode('next');
    return;
  }
  const broke = findBroke(prev, next);
  if (broke) {
    brickJuice(broke, prev, next, true);
    return;
  }
  const hitPaddle = prev.vy > 0 && next.ball.vy < 0 && next.ball.y > HEIGHT * 0.5;
  if (hitPaddle) {
    fx.paddle = 1;
    fx.impact = 1;
    fx.flash = Math.max(fx.flash, 0.55);
    if (!reduce) {
      fx.shake = Math.max(fx.shake, 9);
      fx.hitStop = Math.max(fx.hitStop, 45);
    }
    ripple(next.ball.x, next.ball.y, '#f0c36a');
    fx.flashes.push({ x: next.ball.x, y: next.paddle.y, life: 180, max: 180, radius: 48, color: '#ffe7b0' });
    burst(next.ball.x, next.paddle.y, '#f0c36a', 28, 3.6);
    play('paddle');
    return;
  }
  const hitSide = Math.sign(prev.vx) !== 0 && Math.sign(prev.vx) !== Math.sign(next.ball.vx);
  const hitTop = prev.vy < 0 && next.ball.vy > 0 && next.ball.y < 40;
  if (hitSide || hitTop) {
    burst(next.ball.x, next.ball.y, '#f4ecdf', 10, 2.2);
    fx.flashes.push({ x: next.ball.x, y: next.ball.y, life: 90, max: 90, radius: 16, color: '#fff4df' });
    if (!reduce) fx.shake = Math.max(fx.shake, 2.5);
    play('wall');
  }
}

function steer(dt) {
  if (pointing || mode === 'lost') return;
  const dir = (keys.left || touch.left ? -1 : 0) + (keys.right || touch.right ? 1 : 0);
  if (!dir) return;
  const center = state.paddle.x + state.paddle.w / 2 + dir * 0.68 * dt;
  state = movePaddle(state, center);
}

function decay(dt, now) {
  for (const bit of fx.particles) {
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 0.00085 * dt;
    bit.rot += bit.vr * dt;
    bit.life -= dt;
  }
  fx.particles = fx.particles.filter((bit) => bit.life > 0);
  for (const ring of fx.ripples) {
    ring.radius += dt * 0.11;
    ring.life -= dt;
  }
  fx.ripples = fx.ripples.filter((ring) => ring.life > 0);
  for (const item of fx.floaters) {
    item.y -= dt * 0.028;
    item.life -= dt;
  }
  fx.floaters = fx.floaters.filter((item) => item.life > 0);
  for (const ghost of fx.ghosts) ghost.life -= dt;
  fx.ghosts = fx.ghosts.filter((ghost) => ghost.life > 0);
  for (const flash of fx.flashes) flash.life -= dt;
  fx.flashes = fx.flashes.filter((flash) => flash.life > 0);
  if (comboLeft > 0) {
    comboLeft -= dt;
    if (comboLeft <= 0) combo = 0;
  }
  fx.shake *= reduce ? 0 : 0.02 ** (dt / 170);
  if (fx.shake < 0.15) fx.shake = 0;
  fx.flash = Math.max(0, fx.flash - dt / 90);
  fx.hurt = Math.max(0, fx.hurt - dt / 260);
  fx.paddle = Math.max(0, fx.paddle - dt / 160);
  fx.impact = Math.max(0, fx.impact - dt / 140);
  if (bannerUntil && now > bannerUntil) bannerEl.hidden = true;
}

function rememberTrail() {
  if (mode !== 'play' || state.held) {
    if (state.held) fx.trail.length = 0;
    return;
  }
  const last = fx.trail[fx.trail.length - 1];
  if (!last || (last.x - state.ball.x) ** 2 + (last.y - state.ball.y) ** 2 > 7) {
    fx.trail.push({ x: state.ball.x, y: state.ball.y });
    if (fx.trail.length > 22) fx.trail.shift();
  }
}

function paintBest() {
  const line = document.querySelector('#bestLine');
  if (!line) return;
  let best = 0;
  try {
    best = Number(localStorage.getItem('pozhuang-best') || 0) || 0;
  } catch {
    best = 0;
  }
  if (state.score > best) {
    best = state.score;
    try {
      localStorage.setItem('pozhuang-best', String(best));
    } catch {
      /* ignore */
    }
  }
  line.textContent = `最佳 ${best}`;
}

function syncHud() {
  scoreEl.textContent = String(state.score);
  const speed = speedOf(state.ball);
  speedEl.textContent = speed.toFixed(1);
  speedFill.style.width = `${Math.min(100, (speed / CAP) * 100)}%`;
  speedStat.classList.toggle('hot', speed >= CAP - 0.05);
  speedStat.setAttribute('aria-label', `球速 ${speed.toFixed(1)}，上限 16`);
  if (primed && speed > lastSpeed + 0.05) bump(speedStat);
  if (primed && state.score > lastScore) bump(scoreStat);
  lastSpeed = speed;
  lastScore = state.score;
  primed = true;
  if (livesEl.childElementCount !== 3 || Number(livesEl.dataset.count) !== state.lives) {
    livesEl.dataset.count = String(state.lives);
    renderLives(state.lives);
  }
  paintBest();
  if (levelEl.textContent !== String(state.level)) {
    levelEl.textContent = String(state.level);
    baseMark.style.left = `${(baseSpeed(state.level) / CAP) * 100}%`;
  }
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
  ctx.setTransform(w / WIDTH, 0, 0, h / HEIGHT, 0, 0);
  ctx.imageSmoothingEnabled = true;
}

function pointX(event) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return state.paddle.x + state.paddle.w / 2;
  return ((event.clientX - rect.left) / rect.width) * WIDTH;
}

function frame(now) {
  const dt = Math.min(34, lastFrame ? now - lastFrame : 16);
  lastFrame = now;
  fx.time = now;
  fit();
  if (mode !== 'pause') {
    if (fx.hitStop > 0) {
      fx.hitStop -= dt;
    } else {
      const prev = snap(state);
      const next = step(state);
      state = next;
      const changed = next.score !== prev.score || next.lives !== prev.lives || next.level !== prev.level || next.ball.vx !== prev.vx || next.ball.vy !== prev.vy;
      if (changed) react(prev, state);
      rememberTrail();
    }
    decay(dt, now);
  }
  steer(dt);
  drawFrame(ctx, { state, fx });
  syncHud();
  window.requestAnimationFrame(frame);
}

function bindHold(button, side) {
  const start = (event) => {
    event.preventDefault();
    touch[side] = true;
    button.setPointerCapture(event.pointerId);
  };
  const stop = () => {
    touch[side] = false;
  };
  button.addEventListener('pointerdown', start);
  button.addEventListener('pointerup', stop);
  button.addEventListener('pointercancel', stop);
  button.addEventListener('lostpointercapture', stop);
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button != null && event.button !== 0) return;
  pointing = true;
  gesture = { x: event.clientX, y: event.clientY, moved: false };
  canvas.setPointerCapture(event.pointerId);
  state = movePaddle(state, pointX(event));
});

canvas.addEventListener('pointermove', (event) => {
  if (!pointing && event.pointerType !== 'mouse') return;
  if (gesture && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 8) gesture.moved = true;
  state = movePaddle(state, pointX(event));
});

function endGesture() {
  const tap = gesture && !gesture.moved;
  pointing = false;
  gesture = null;
  if (tap) serve();
}

canvas.addEventListener('pointerup', endGesture);
canvas.addEventListener('pointercancel', () => {
  pointing = false;
  gesture = null;
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'ArrowLeft' || key === 'a' || key === 'A') keys.left = true;
  if (key === 'ArrowRight' || key === 'd' || key === 'D') keys.right = true;
  const onControl = event.target instanceof Element && event.target.closest('button, a');
  if ((key === ' ' || key === 'Enter') && onControl) return;
  if (key === ' ' || key.startsWith('Arrow')) event.preventDefault();
  if (key === ' ' || key === 'Enter' || key === 'ArrowUp') {
    if (mode === 'lost') resetMatch();
    else if (mode === 'pause') setMode('play');
    else serve();
  } else if (key === 'p' || key === 'P' || key === 'Escape') {
    if (mode === 'pause') setMode('play');
    else if (mode === 'play') setMode('pause');
  } else if (key === 'm' || key === 'M') {
    setMuted(!isMuted());
    renderMute();
  } else if (key === 'r' || key === 'R') {
    resetMatch();
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') keys.left = false;
  if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') keys.right = false;
});

window.addEventListener('blur', () => {
  keys.left = false;
  keys.right = false;
  touch.left = false;
  touch.right = false;
  pointing = false;
});

serveBtn.addEventListener('click', () => {
  unlock();
  if (mode === 'pause') setMode('play');
  else if (mode === 'lost') resetMatch();
  else serve();
});

pauseBtn.addEventListener('click', () => {
  if (mode === 'pause') setMode('play');
  else if (mode === 'play') setMode('pause');
});

muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  renderMute();
});

resetBtn.addEventListener('click', () => {
  unlock();
  resetMatch();
});

bindHold(document.querySelector('#nudgeLeft'), 'left');
bindHold(document.querySelector('#nudgeRight'), 'right');

if (new URLSearchParams(location.search).has('debug')) {
  Object.defineProperty(globalThis, '__pozhuang', { get: () => state });
}

renderMute();
baseMark.style.left = `${(baseSpeed(state.level) / CAP) * 100}%`;
renderLives(state.lives);
setMode('ready');
window.requestAnimationFrame(frame);
