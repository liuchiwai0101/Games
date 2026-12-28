import {
  COLORS, choosePlane, coordOf, createGame, demoPlay, demoWin, finishedCount,
  legalPlanes, movePlane, roll,
} from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';
import { VIEW, canvasPoint, drawBoard, hitPlane, pointOf } from './draw.js';

const canvas = document.querySelector('#view');
const ctx = canvas.getContext('2d');
const veil = document.querySelector('#veil');
const seal = document.querySelector('#seal');
const sealText = document.querySelector('#sealText');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const beginBtn = document.querySelector('#begin');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const diceBtn = document.querySelector('#dice');
const dieFaceEl = document.querySelector('#dieFace');
const plyEl = document.querySelector('#ply');
const turnLabel = document.querySelector('#turnLabel');
const homesEl = document.querySelector('#homes');
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const seatButtons = [...document.querySelectorAll('[data-seats]')];

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
const demo = params.get('demo');

let mode = 'ai';
let seats = 4;
let game = createGame({ seats });
let phase = 'ready';
let busy = false;
let diceFace = 1;
let diceSpin = 0;
let mover = null;
let bursts = [];
let lastFrame = 0;
let raf = 0;

function humanTurn() {
  if (mode === 'hot') return true;
  return game.turn === 0;
}

function sideName(side) {
  return `${COLORS[side].name}方`;
}

function setStatus(text) {
  statusEl.textContent = text;
  liveEl.textContent = text;
}

function paintMute() {
  muteBtn.setAttribute('aria-pressed', isMuted() ? 'true' : 'false');
  muteBtn.textContent = isMuted() ? '靜音' : '聲音';
  muteBtn.classList.toggle('is-muted', isMuted());
}

function paintHud() {
  plyEl.textContent = String(game.ply);
  turnLabel.textContent = sideName(game.turn);
  turnLabel.style.color = COLORS[game.turn].soft;
  homesEl.innerHTML = game.active.map((side) => (
    `<span class="homechip" style="--c:${COLORS[side].hex}"><i></i>${COLORS[side].name} ${finishedCount(game, side)}/4</span>`
  )).join('');
  diceBtn.disabled = phase !== 'play' || busy || game.winner >= 0 || game.rolled || !humanTurn();
  diceBtn.textContent = game.rolled ? '選飛機' : '擲骰';
  paintDie();
}

function paintDie() {
  const face = game.dice || diceFace || 1;
  dieFaceEl.dataset.face = String(face);
  dieFaceEl.classList.toggle('is-spin', Boolean(busy && !game.rolled && diceSpin));
  dieFaceEl.setAttribute('aria-label', `骰子 ${face}`);
}

function showVeil(kind) {
  veil.hidden = false;
  veil.classList.toggle('end', kind === 'win' || kind === 'lose');
  seal.hidden = !(kind === 'win' || kind === 'lose');
  if (kind === 'ready') {
    kicker.textContent = '機場';
    veilTitle.textContent = '飛行棋';
    veilCopy.textContent = '擲出六點才能起飛。沿航線前進，同色可跳四格，停在飛行格就沿虛線飛到對面。先把四架飛機送回終點的一方獲勝。';
    beginBtn.textContent = '起飛';
    veilHint.textContent = '空白鍵擲骰，點發亮的飛機前進';
  } else if (kind === 'win') {
    sealText.textContent = '勝';
    kicker.textContent = '終點';
    veilTitle.textContent = `${sideName(game.winner)}勝`;
    veilCopy.textContent = '四架飛機都回到中央終點。航線已清，可以再開一局。';
    beginBtn.textContent = '再來一局';
    veilHint.textContent = 'R 重開';
  } else {
    sealText.textContent = '敗';
    kicker.textContent = '終點';
    veilTitle.textContent = `${sideName(game.winner)}勝`;
    veilCopy.textContent = '對方先把四架飛機送回終點。再擲一次，把航線搶回來。';
    beginBtn.textContent = '再來一局';
    veilHint.textContent = 'R 重開';
  }
}

function hideVeil() {
  veil.hidden = true;
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const css = canvas.clientWidth;
  canvas.width = Math.round(VIEW * dpr);
  canvas.height = Math.round(VIEW * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
  lastFrame = now;
  bursts = bursts.filter((burst) => {
    burst.r += 46 * dt;
    burst.a -= 1.4 * dt;
    return burst.a > 0;
  });
  if (diceSpin) diceSpin += dt * 10;
  drawBoard(ctx, game, {
    legal: phase === 'play' && humanTurn() && !busy ? legalPlanes(game) : [],
    mover,
    bursts,
  });
  if (busy && !game.rolled && diceSpin) {
    dieFaceEl.dataset.face = String(1 + (Math.floor(diceSpin * 8) % 6));
    dieFaceEl.classList.add('is-spin');
  }
  raf = requestAnimationFrame(frame);
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, reduce ? 0 : ms));
}

function burstAt(side, progress, plane) {
  const [r, c] = coordOf(side, progress, plane);
  const p = pointOf(r, c);
  bursts.push({ x: p.x, y: p.y, r: 8, a: 0.9 });
}

async function animateMove(before, after) {
  const move = after.lastMove;
  if (!move || move.type !== 'move') return;
  const side = move.side;
  const plane = move.plane;
  const start = before.planes[side][plane].progress;
  const path = [];
  if (start < 0) path.push(0);
  else {
    const raw = start + before.dice;
    if (start <= 50 && raw > 50) {
      for (let p = start + 1; p <= Math.min(raw, 57); p += 1) path.push(Math.min(p, 57));
      if (move.progress < Math.min(raw, 57)) path.push(move.progress);
    } else if (start > 50 && raw > 57) {
      for (let p = start + 1; p <= 57; p += 1) path.push(p);
      path.push(move.progress);
    } else {
      for (let p = start + 1; p <= start + before.dice; p += 1) path.push(p);
    }
  }
  (move.events || []).forEach((event) => {
    if (event.type === 'jump' || event.type === 'fly') path.push(event.progress);
  });
  play(start < 0 ? 'takeoff' : 'hop');
  for (const progress of path) {
    const [r, c] = coordOf(side, progress, plane);
    mover = { side, plane, coord: [r, c], lift: 10 };
    await wait(progress === path[path.length - 1] ? 90 : 70);
    mover.lift = 0;
    if (move.events?.some((event) => event.progress === progress && event.type === 'jump')) play('jump');
    if (move.events?.some((event) => event.progress === progress && event.type === 'fly')) play('fly');
  }
  mover = null;
  if (move.captured?.length) {
    play('hit');
    burstAt(side, move.progress, plane);
  }
  if (move.progress >= 57) {
    play('home');
    burstAt(side, 57, plane);
  }
}

async function afterRoll(next) {
  game = next;
  diceFace = next.dice || diceFace;
  paintHud();
  if (next.lastMove?.type === 'triple') {
    play('hit');
    setStatus('連續三個六，剛走的飛機退回機場。');
    await wait(700);
    game = { ...game, lastMove: null };
    paintHud();
    maybeAi();
    return;
  }
  if (next.lastMove?.type === 'pass') {
    setStatus(`${sideName(next.lastMove.side)}擲出 ${next.lastMove.dice}，沒有飛機可走。`);
    await wait(650);
    maybeAi();
    return;
  }
  const who = sideName(game.turn);
  setStatus(game.dice === 6 ? `${who}擲出六，可以起飛或前進，並再擲一次。` : `${who}擲出 ${game.dice}，點一架發亮的飛機。`);
  if (!humanTurn()) {
    await wait(420);
    const pick = choosePlane(game);
    if (pick >= 0) await takeMove(pick);
  }
}

async function takeMove(index) {
  if (busy || !game.rolled) return;
  busy = true;
  paintHud();
  const before = game;
  const next = movePlane(game, index);
  if (next === game) {
    busy = false;
    play('deny');
    return;
  }
  await animateMove(before, next);
  game = next;
  busy = false;
  paintHud();
  if (game.winner >= 0) {
    play('win');
    const humanWon = mode === 'hot' || game.winner === 0;
    phase = 'end';
    showVeil(humanWon ? 'win' : 'lose');
    setStatus(`${sideName(game.winner)}四架飛機都回到終點。`);
    return;
  }
  if (game.dice === 6 && game.turn === before.turn) {
    setStatus(`${sideName(game.turn)}再擲一次。`);
  } else {
    setStatus(`輪到${sideName(game.turn)}。`);
  }
  maybeAi();
}

async function doRoll() {
  if (phase !== 'play' || busy || game.rolled || game.winner >= 0 || !humanTurn()) return;
  unlock();
  busy = true;
  diceSpin = 0.2;
  play('dice');
  paintHud();
  await wait(380);
  diceSpin = 0;
  const next = roll(game);
  busy = false;
  await afterRoll(next);
}

async function maybeAi() {
  if (phase !== 'play' || game.winner >= 0 || humanTurn() || busy) return;
  busy = true;
  paintHud();
  await wait(480);
  diceSpin = 0.2;
  play('dice');
  await wait(360);
  diceSpin = 0;
  const next = roll(game);
  busy = false;
  await afterRoll(next);
}

function startGame() {
  unlock();
  play('ui');
  if (demo === 'play') game = demoPlay();
  else if (demo === 'win') game = demoWin();
  else game = createGame({ seats });
  phase = game.winner >= 0 ? 'end' : 'play';
  busy = false;
  mover = null;
  hideVeil();
  paintHud();
  if (game.winner >= 0) {
    showVeil(mode === 'hot' || game.winner === 0 ? 'win' : 'lose');
    setStatus(`${sideName(game.winner)}四架飛機都回到終點。`);
    return;
  }
  setStatus(`輪到${sideName(game.turn)}。擲出六點才能起飛。`);
  maybeAi();
}

function resetToReady() {
  game = createGame({ seats });
  phase = 'ready';
  busy = false;
  showVeil('ready');
  paintHud();
  setStatus('擲出六點才能起飛。');
}

modeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    mode = button.dataset.mode;
    modeButtons.forEach((item) => {
      const on = item === button;
      item.classList.toggle('on', on);
      item.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    play('ui');
    resetToReady();
  });
});

seatButtons.forEach((button) => {
  button.addEventListener('click', () => {
    seats = Number(button.dataset.seats);
    seatButtons.forEach((item) => {
      const on = item === button;
      item.classList.toggle('on', on);
      item.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    play('ui');
    resetToReady();
  });
});

beginBtn.addEventListener('click', startGame);
diceBtn.addEventListener('click', doRoll);
resetBtn.addEventListener('click', () => {
  play('ui');
  resetToReady();
});
muteBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  paintMute();
  if (!isMuted()) unlock();
});

canvas.addEventListener('pointerdown', (event) => {
  if (phase !== 'play' || busy || !game.rolled || !humanTurn()) return;
  const p = canvasPoint(canvas, event);
  const index = hitPlane(game, p.x, p.y);
  if (index >= 0 && legalPlanes(game).includes(index)) takeMove(index);
  else play('deny');
});

window.addEventListener('keydown', (event) => {
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    if (phase === 'ready' || phase === 'end') startGame();
    else doRoll();
  } else if (event.key === 'r' || event.key === 'R') resetToReady();
  else if (event.key === 'm' || event.key === 'M') {
    setMuted(!isMuted());
    paintMute();
  } else if (['1', '2', '3', '4'].includes(event.key) && game.rolled && humanTurn()) {
    takeMove(Number(event.key) - 1);
  }
});

window.addEventListener('resize', resize);
paintMute();
resize();
resetToReady();
if (demo === 'play' || demo === 'win') startGame();
raf = requestAnimationFrame(frame);
