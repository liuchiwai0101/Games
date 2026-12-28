import {
  HOLES,
  NEIGHBORS,
  allMoves,
  applyMove,
  choose,
  countHome,
  createGame,
  findMove,
  hopsFrom,
  movesOf,
  reachHops,
  stepsFrom,
} from './game.js';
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
const settleBtn = document.querySelector('#settle');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const undoBtn = document.querySelector('#undo');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const redHomeEl = document.querySelector('#redHome');
const jadeHomeEl = document.querySelector('#jadeHome');
const redStat = document.querySelector('#redStat');
const jadeStat = document.querySelector('#jadeStat');
const turnChip = document.querySelector('#turnChip');
const turnPip = document.querySelector('#turnPip');
const turnLabel = document.querySelector('#turnLabel');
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

const tally = { red: 0, jade: 0, streak: 0, best: loadBest() };

let opponent = loadMode();
let state = createGame();
let history = [];
let phase = 'ready';
let thinking = false;
let thinkTimer = 0;
let bannerTimer = 0;
let line = '';
let snapshot = null;
let selected = -1;
let hover = -1;
let cursor = 117;
let showCursor = false;
let pointerInside = false;
let lastFrame = 0;
let veilKey = '';
let chain = null;
let anim = null;
let pendingMove = null;

function loadBest() {
  try {
    return Number(localStorage.getItem('tiaoqi-best') || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem('tiaoqi-best', String(value));
  } catch {
    /* ignore private-mode storage */
  }
}

function loadMode() {
  try {
    const saved = localStorage.getItem('tiaoqi-mode');
    if (saved === 'hot' || saved === 'ai') return saved;
  } catch {
    /* ignore */
  }
  return 'ai';
}

function saveMode() {
  try {
    localStorage.setItem('tiaoqi-mode', opponent);
  } catch {
    /* ignore */
  }
}

function sideName(side) {
  return side === 1 ? '朱' : '翠';
}

function viewCells() {
  if (!chain) return state.cells;
  const cells = state.cells.slice();
  cells[chain.from] = 0;
  cells[chain.at] = chain.side;
  return cells;
}

function statusText() {
  if (phase === 'ready') {
    return opponent === 'ai' ? '朱先。你執朱，電腦執翠。' : '朱先。同機輪流跳。';
  }
  if (state.winner === 1) return opponent === 'ai' ? '朱珠十粒入營。你勝。' : '朱珠十粒入營。';
  if (state.winner === 2) return opponent === 'ai' ? '翠珠十粒入營。電腦勝。' : '翠珠十粒入營。';
  if (thinking) return '電腦思考中。';
  if (chain) return '連跳中。可再跳，或按落定。';
  if (selected >= 0) return '已選珠。點金點走一步，或點綠圈起跳。';
  return state.turn === 1 ? '輪到朱珠。' : '輪到翠珠。';
}

function speak(next) {
  line = next;
}

function canPlay() {
  if (thinking || state.winner || phase === 'end' || anim) return false;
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
  const hint = coarse ? '先點己珠，再點空位或跳點' : '點珠再點落點，或用方向鍵後按 Enter';
  if (phase === 'end' && state.winner === 1) {
    return {
      kicker: '入營',
      title: opponent === 'ai' ? '你勝' : '朱勝',
      copy: '十粒朱珠都到了對營。',
      cta: '再來一局',
      hint: '再來一局，或按 R',
      seal: '勝',
    };
  }
  if (phase === 'end' && state.winner === 2) {
    return {
      kicker: '入營',
      title: opponent === 'ai' ? '電腦勝' : '翠勝',
      copy: '十粒翠珠都到了對營。',
      cta: '再來一局',
      hint: '再來一局，或按 R',
      seal: '勝',
    };
  }
  return {
    kicker: '開局',
    title: '跳棋',
    copy: opponent === 'ai'
      ? '你執朱，電腦執翠。\n隔子跳、可連跳，十珠先入對營即勝。'
      : '兩人同機，朱先。\n隔子跳、可連跳，十珠先入對營即勝。',
    cta: '入局',
    hint,
    seal: '',
  };
}

function highlights() {
  if (!canPlay() && !chain) return { steps: [], hops: [], trail: chain ? chain.path : [] };
  if (chain) {
    return {
      steps: [],
      hops: hopsFrom(state.cells, chain.at, chain.from),
      trail: chain.path,
    };
  }
  if (selected < 0) return { steps: [], hops: [], trail: [] };
  const { spots } = reachHops(state.cells, selected);
  return {
    steps: stepsFrom(state.cells, selected),
    hops: spots,
    trail: [],
  };
}

function renderChrome() {
  const playing = phase === 'play';
  veil.hidden = playing;
  veil.classList.toggle('end', phase === 'end');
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
  if (phase === 'end') resultScore.querySelector('strong').textContent = String(state.ply);
  bestLine.textContent = `對電腦連勝 ${tally.best}`;

  const redHome = countHome(state.cells, 1);
  const jadeHome = countHome(state.cells, 2);
  if (redHomeEl.textContent !== String(redHome)) {
    if (redHomeEl.textContent !== '') bump(redStat);
    redHomeEl.textContent = String(redHome);
  }
  if (jadeHomeEl.textContent !== String(jadeHome)) {
    if (jadeHomeEl.textContent !== '') bump(jadeStat);
    jadeHomeEl.textContent = String(jadeHome);
  }
  const label = state.winner === 1 ? '朱勝' : state.winner === 2 ? '翠勝' : thinking ? '思考' : chain ? '連跳' : state.turn === 1 ? '朱' : '翠';
  const pipSide = state.winner === 2 || (!state.winner && (chain ? chain.side : state.turn) === 2) ? 'jade' : 'red';
  turnLabel.textContent = label;
  turnPip.className = `pip ${pipSide}`;
  turnChip.classList.toggle('thinking', thinking);
  turnChip.classList.toggle('won', Boolean(state.winner));
  for (const button of modeButtons) {
    const on = button.dataset.mode === opponent;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  undoBtn.disabled = history.length === 0 && !chain;
  thinkingEl.hidden = !thinking;
  settleBtn.hidden = !chain;
  const text = line || statusText();
  if (statusEl.textContent !== text) statusEl.textContent = text;
  if (liveEl.textContent !== text) liveEl.textContent = text;
  const who = state.winner === 1 ? '朱勝' : state.winner === 2 ? '翠勝' : thinking ? '電腦思考中' : state.turn === 1 ? '輪到朱珠' : '輪到翠珠';
  canvas.setAttribute('aria-label', `六角星跳棋盤，${who}`);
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
  snapshot = { red: tally.red, jade: tally.jade, streak: tally.streak, best: tally.best };
  if (state.winner === 1) tally.red += 1;
  if (state.winner === 2) tally.jade += 1;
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
  tally.red = snapshot.red;
  tally.jade = snapshot.jade;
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

function spawnLand(id, side, hop) {
  const p = pointOf(id);
  fx.ripples.push({ x: p.x, y: p.y, radius: 8, life: 380, max: 380, color: 'rgba(90, 28, 20, 0.4)' });
  fx.ripples.push({
    x: p.x,
    y: p.y,
    radius: 4,
    life: 260,
    max: 260,
    color: side === 1 ? 'rgba(255, 180, 160, 0.7)' : 'rgba(140, 230, 200, 0.7)',
  });
  fx.flashes.push({ x: p.x, y: p.y, radius: 22, life: 140, max: 140 });
  burst(p, side === 1 ? '#e24a3c' : '#3dbe96', fx.reduce ? 4 : hop ? 14 : 10, hop ? 0.28 : 0.18);
}

function spawnWin() {
  const side = state.winner;
  for (let id = 0; id < state.cells.length; id += 1) {
    if (state.cells[id] !== side) continue;
    const p = pointOf(id);
    burst(p, '#e24b42', fx.reduce ? 3 : 8, 0.3);
    burst(p, '#f6e7c4', fx.reduce ? 2 : 4, 0.16);
  }
  fx.floaters.push({
    x: VIEW / 2,
    y: VIEW / 2,
    text: '入營',
    life: 1100,
    max: 1100,
    color: '#f0d2b0',
  });
}

function finishMove(mover) {
  const over = Boolean(state.winner);
  thinking = !over && opponent === 'ai' && state.turn === 2;
  selected = -1;
  chain = null;
  if (!fx.reduce) fx.shake = Math.max(fx.shake, over ? 7 : 1.6);
  if (over) {
    thinking = false;
    spawnWin();
    play('win');
    recordResult();
    phase = 'end';
  } else {
    play(state.last && state.last.hop ? 'hop' : 'step');
  }
  const hops = state.last ? state.last.path.length - 1 : 0;
  const who = sideName(mover);
  speak(over
    ? `${who}珠入營。${statusText()}`
    : `${who}珠${state.last && state.last.hop ? `連跳 ${hops} 孔` : '走了一步'}。${thinking ? '電腦思考中。' : statusText()}`);
  renderChrome();
  if (thinking) scheduleAi();
}

function commitMove(move) {
  history.push(state);
  const mover = state.turn;
  state = applyMove(state, move);
  spawnLand(move.to, mover, move.hop);
  finishMove(mover);
}

function startAnim(move, then) {
  if (reduce) {
    then();
    return;
  }
  const segs = Math.max(1, move.path.length - 1);
  anim = {
    path: move.path,
    hop: move.hop,
    side: state.cells[move.from] || (chain && chain.side) || state.turn,
    from: move.from,
    to: move.to,
    t: 0,
    dur: (move.hop ? 220 : 180) * segs,
    born: performance.now(),
    then,
  };
}

function scheduleAi() {
  window.clearTimeout(thinkTimer);
  if (opponent !== 'ai' || state.turn !== 2 || state.winner || phase !== 'play') {
    thinking = false;
    return;
  }
  thinking = true;
  thinkTimer = window.setTimeout(answerAi, reduce ? 70 : 460);
}

function answerAi() {
  thinking = false;
  if (opponent !== 'ai' || state.turn !== 2 || state.winner || phase !== 'play') {
    renderChrome();
    return;
  }
  const move = choose(state);
  if (!move) {
    renderChrome();
    return;
  }
  startAnim(move, () => commitMove(move));
  renderChrome();
}

function beginChain(from, to) {
  const side = state.cells[from];
  chain = { from, at: to, path: [from, to], side };
  selected = to;
  play('hop');
  spawnLand(to, side, true);
  speak('連跳中。可再跳，或按落定。');
  renderChrome();
}

function extendChain(to) {
  const hops = hopsFrom(state.cells, chain.at, chain.from);
  if (!hops.includes(to)) return false;
  const path = chain.path.concat(to);
  const move = { from: chain.from, to, path, hop: true };
  startAnim({ ...move, path: [chain.at, to] }, () => {
    chain.at = to;
    chain.path = path;
    selected = to;
    play('hop');
    spawnLand(to, chain.side, true);
    const more = hopsFrom(state.cells, chain.at, chain.from);
    if (!more.length) settleChain();
    else {
      speak('連跳中。可再跳，或按落定。');
      renderChrome();
    }
  });
  return true;
}

function settleChain() {
  if (!chain) return;
  const move = { from: chain.from, to: chain.at, path: chain.path.slice(), hop: true };
  chain = null;
  commitMove(move);
}

function playPath(move) {
  startAnim(move, () => commitMove(move));
  selected = -1;
  renderChrome();
}

function humanTap(index) {
  if (index < 0 || thinking || state.winner || phase === 'end' || anim) return;
  if (opponent === 'ai' && phase === 'play' && state.turn !== 1) return;
  unlock();
  if (phase === 'ready') phase = 'play';

  if (chain) {
    if (index === chain.at) {
      settleChain();
      return;
    }
    if (extendChain(index)) return;
    play('deny');
    if (!fx.reduce) fx.shake = Math.max(fx.shake, 3.2);
    return;
  }

  const cells = state.cells;
  if (selected >= 0) {
    if (index === selected) {
      selected = -1;
      speak(statusText());
      renderChrome();
      return;
    }
    const steps = stepsFrom(cells, selected);
    if (steps.includes(index)) {
      playPath({ from: selected, to: index, path: [selected, index], hop: false });
      return;
    }
    const hopNow = hopsFrom(cells, selected, selected);
    if (hopNow.includes(index)) {
      const from = selected;
      startAnim({ from, to: index, path: [from, index], hop: true, side: cells[from] }, () => {
        beginChain(from, index);
        const more = hopsFrom(state.cells, index, from);
        if (!more.length) settleChain();
      });
      selected = -1;
      renderChrome();
      return;
    }
    const far = findMove(state, selected, index);
    if (far) {
      playPath(far);
      return;
    }
    if (cells[index] === state.turn) {
      selected = index;
      play('select');
      speak(statusText());
      renderChrome();
      return;
    }
    play('deny');
    if (!fx.reduce) fx.shake = Math.max(fx.shake, 3.2);
    return;
  }

  if (cells[index] === state.turn) {
    selected = index;
    play('select');
    speak(statusText());
    renderChrome();
    return;
  }
  play('deny');
}

function clearBoard() {
  cancelThink();
  state = createGame();
  history = [];
  fx.particles.length = 0;
  fx.ripples.length = 0;
  fx.floaters.length = 0;
  fx.flashes.length = 0;
  fx.shake = 0;
  snapshot = null;
  selected = -1;
  hover = -1;
  cursor = 117;
  chain = null;
  anim = null;
  pendingMove = null;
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
  if (chain) {
    unlock();
    play('ui');
    chain = null;
    selected = -1;
    flashBanner('取消連跳');
    speak(statusText());
    renderChrome();
    return;
  }
  if (!history.length) {
    play('deny');
    return;
  }
  unlock();
  play('ui');
  cancelThink();
  anim = null;
  if (snapshot) revertResult();
  let times = 1;
  if (opponent === 'ai' && state.turn === 1 && history.length >= 2) times = 2;
  while (times > 0 && history.length) {
    state = history.pop();
    times -= 1;
  }
  selected = -1;
  chain = null;
  phase = state.winner ? 'end' : 'play';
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
  try {
    fit();
    decay(dt);
    if (anim) {
      anim.t = Math.min(1, Math.max(0, (now - anim.born) / Math.max(1, anim.dur)));
      if (anim.t >= 1) {
        const done = anim.then;
        anim = null;
        if (done) done();
      }
    }
    const marks = highlights();
    canvas.style.cursor = canPlay() || chain ? 'pointer' : 'default';
    drawBoard(ctx, {
      cells: viewCells(),
      selected: chain ? chain.at : selected,
      hover: pointerInside ? hover : -1,
      cursor,
      showCursor,
      steps: marks.steps,
      hops: marks.hops,
      trail: marks.trail,
      last: state.last,
      anim,
      now,
      fx,
      winner: state.winner,
    });
  } catch (error) {
    console.error(error);
  }
  window.requestAnimationFrame(frame);
}

function nearestCursor(dir) {
  const from = HOLES[cursor];
  let best = cursor;
  let bestScore = Infinity;
  for (const id of NEIGHBORS[cursor] || []) {
    const hole = HOLES[id];
    const dx = hole.x - from.x;
    const dy = hole.y - from.y;
    let score = Infinity;
    if (dir === 'ArrowLeft') score = dx < -0.1 ? -dx + Math.abs(dy) : Infinity;
    if (dir === 'ArrowRight') score = dx > 0.1 ? dx + Math.abs(dy) : Infinity;
    if (dir === 'ArrowUp') score = dy < -0.1 ? -dy + Math.abs(dx) : Infinity;
    if (dir === 'ArrowDown') score = dy > 0.1 ? dy + Math.abs(dx) : Infinity;
    if (score < bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button != null && event.button !== 0) return;
  unlock();
  showCursor = false;
  const point = localPoint(event);
  if (!point) return;
  humanTap(indexAt(point.x, point.y));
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
  if (key === 'Escape' && chain) {
    settleChain();
    return;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
    if (phase !== 'play') return;
    showCursor = true;
    canvas.focus();
    cursor = nearestCursor(key);
    return;
  }
  if (key === ' ' || key === 'Enter') {
    if (phase === 'ready') begin();
    else if (phase === 'end') restartIntoPlay();
    else humanTap(cursor);
  }
});

function setOpponent(next) {
  if (next !== 'ai' && next !== 'hot') return;
  if (next === opponent && history.length === 0 && phase !== 'end' && !chain) {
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

settleBtn.addEventListener('click', () => {
  unlock();
  settleChain();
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

function forceWin(side = 1) {
  const cells = Array(121).fill(0);
  const redCamp = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const jadeCamp = [111, 112, 113, 114, 115, 116, 117, 118, 119, 120];
  const jadeChase = [60, 61, 62, 70, 71, 72, 80, 90, 100, 110];
  const redChase = [10, 20, 30, 40, 50, 58, 68, 78, 88, 98];
  if (side === 1) {
    for (const id of redCamp) cells[id] = 1;
    for (const id of jadeChase) cells[id] = 2;
  } else {
    for (const id of jadeCamp) cells[id] = 2;
    for (const id of redChase) cells[id] = 1;
  }
  history.push(state);
  state = {
    cells,
    turn: side,
    winner: side,
    last: { from: side === 1 ? 16 : 104, to: side === 1 ? 0 : 120, path: [side === 1 ? 16 : 104, side === 1 ? 0 : 120], side, hop: true },
    ply: Math.max(28, state.ply),
  };
  phase = 'end';
  thinking = false;
  chain = null;
  selected = -1;
  anim = null;
  spawnWin();
  recordResult();
  speak(statusText());
  renderChrome();
}

if (new URLSearchParams(location.search).has('debug')) {
  Object.defineProperty(globalThis, '__tiaoqi', {
    configurable: true,
    get() {
      return {
        state,
        phase,
        thinking,
        opponent,
        history: history.length,
        tally,
        selected,
        chain,
        tap: humanTap,
        undo: undoMove,
        begin,
        forceWin,
        moves: () => allMoves(state),
        movesOf: (from) => movesOf(state.cells, from),
      };
    },
  });
}

renderMute();
speak(statusText());
renderChrome();
window.requestAnimationFrame(frame);
