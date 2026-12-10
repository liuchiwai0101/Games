import { choose, counts, createGame, flips, legal, place } from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';
import { VIEW, cellCenter, drawScene, indexAt } from './draw.js';

const canvas = document.querySelector('#view');
const ctx = canvas.getContext('2d');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const blackCountEl = document.querySelector('#blackCount');
const whiteCountEl = document.querySelector('#whiteCount');
const blackStat = document.querySelector('#blackStat');
const whiteStat = document.querySelector('#whiteStat');
const turnChip = document.querySelector('#turnChip');
const turnLabel = document.querySelector('#turnLabel');
const veil = document.querySelector('#veil');
const seal = document.querySelector('#seal');
const sealText = document.querySelector('#sealText');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const resultBox = document.querySelector('#result');
const resBlack = document.querySelector('#resBlack');
const resWhite = document.querySelector('#resWhite');
const bestLine = document.querySelector('#bestLine');
const serveBtn = document.querySelector('#serve');
const bannerEl = document.querySelector('#banner');
const hintBtn = document.querySelector('#hint');
const undoBtn = document.querySelector('#undo');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const modeButtons = [...document.querySelectorAll('.modes button')];
const card = veil.querySelector('.card');

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const OPENING = [27, 28, 35, 36];

let mode = 'ai';
let phase = 'intro';
let state = createGame();
let history = [];
let discs = [];
let thinking = false;
let epoch = 0;
let recorded = false;
let snapshotBeforeRecord = null;
let hover = -1;
let cursor = 19;
let keyNav = false;
let lastIndex = -1;
let suggest = -1;
let suggestUntil = 0;
let denyIndex = -1;
let denyUntil = 0;
let shake = 0;
let bannerUntil = 0;
let aiTimer = 0;
let endTimer = 0;
let lastFrame = 0;
let particles = [];
let ripples = [];
let floaters = [];

function loadRec() {
  try {
    const raw = JSON.parse(localStorage.getItem('heibai-record') || '{}');
    return {
      games: Number(raw.games) || 0,
      wins: Number(raw.wins) || 0,
      streak: Number(raw.streak) || 0,
      best: Number(raw.best) || 0,
    };
  } catch {
    return { games: 0, wins: 0, streak: 0, best: 0 };
  }
}

function saveRec(rec) {
  try {
    localStorage.setItem('heibai-record', JSON.stringify(rec));
  } catch {
    /* ignore private-mode storage */
  }
}

function easeOutBack(t) {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

function shownSide(disc, now) {
  if (disc.kind === 'idle' || disc.dur <= 0) return disc.to;
  if (now < disc.start) return disc.from;
  const p = Math.min(1, (now - disc.start) / disc.dur);
  if (disc.kind === 'drop') return disc.to;
  if (disc.kind === 'away') return p > 0.92 ? disc.to : disc.from;
  return p * Math.PI < Math.PI / 2 ? disc.from : disc.to;
}

function poseOf(disc, now) {
  if (disc.kind === 'idle' || disc.dur <= 0) return { side: disc.to, sx: 1, lift: 0, pop: 1 };
  if (now < disc.start) return { side: disc.from, sx: 1, lift: 0, pop: disc.from ? 1 : 0 };
  const p = Math.min(1, (now - disc.start) / disc.dur);
  if (disc.kind === 'drop') {
    return { side: disc.to, sx: 1, lift: (1 - p) * 16, pop: Math.max(0.01, easeOutBack(p)) };
  }
  if (disc.kind === 'away') return { side: disc.from, sx: 1, lift: p * 12, pop: Math.max(0, 1 - p) };
  const angle = p * Math.PI;
  return {
    side: angle < Math.PI / 2 ? disc.from : disc.to,
    sx: Math.cos(angle),
    lift: Math.sin(angle) * 10,
    pop: 1,
  };
}

function blankDisc() {
  return { from: 0, to: 0, start: 0, dur: 0, kind: 'idle', emitted: true };
}

function resetDiscs() {
  discs = Array.from({ length: 64 }, blankDisc);
}

function dist(index, origin) {
  if (origin < 0) return index;
  return Math.abs((index % 8) - (origin % 8)) + Math.abs(Math.floor(index / 8) - Math.floor(origin / 8));
}

function animateTo(cells, origin, opts = {}) {
  const now = performance.now();
  const stagger = opts.stagger ?? (reduce ? 0 : 46);
  const spinDur = opts.dur ?? (reduce ? 0 : 340);
  const jobs = [];
  for (let i = 0; i < 64; i += 1) {
    const target = cells[i];
    const current = shownSide(discs[i], now);
    if (current === target && discs[i].to === target && discs[i].kind === 'idle') continue;
    jobs.push({ i, from: current, to: target });
  }
  jobs.sort((a, b) => dist(a.i, origin) - dist(b.i, origin));
  const gen = epoch;
  jobs.forEach((job, k) => {
    if (reduce || job.from === job.to) {
      discs[job.i] = { from: job.to, to: job.to, start: 0, dur: 0, kind: 'idle', emitted: true };
      return;
    }
    const kindName = job.to === 0 ? 'away' : job.from === 0 ? 'drop' : 'spin';
    discs[job.i] = {
      from: job.from,
      to: job.to,
      start: now + k * stagger,
      dur: kindName === 'spin' ? spinDur : 280,
      kind: kindName,
      emitted: false,
    };
    if (opts.sound && kindName !== 'away') {
      const kind = kindName === 'drop' ? 'place' : 'flip';
      window.setTimeout(() => {
        if (gen === epoch) play(kind, k);
      }, k * stagger);
    }
  });
}

function deal(withSound) {
  if (reduce) {
    for (let i = 0; i < 64; i += 1) {
      discs[i] = { from: state.cells[i], to: state.cells[i], start: 0, dur: 0, kind: 'idle', emitted: true };
    }
    return;
  }
  const gen = epoch;
  OPENING.forEach((index, k) => {
    discs[index] = {
      from: 0,
      to: state.cells[index],
      start: performance.now() + 70 + k * 90,
      dur: 320,
      kind: 'drop',
      emitted: false,
    };
  });
  if (!withSound) return;
  play('deal');
  OPENING.forEach((_, k) => {
    window.setTimeout(() => {
      if (gen === epoch) play('tick', k);
    }, 110 + k * 90);
  });
}

function busyAnim(now = performance.now()) {
  return discs.some((disc) => disc.kind !== 'idle' && now < disc.start + disc.dur);
}

function burst(x, y, color, count, power) {
  const n = reduce ? Math.min(4, count) : count;
  for (let i = 0; i < n; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const force = power * (0.45 + Math.random() * 0.8);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * force,
      vy: Math.sin(angle) * force - 0.03,
      life: 460 + Math.random() * 220,
      max: 680,
      color,
      r: 1.4 + Math.random() * 2,
      w: 3 + Math.random() * 4,
      h: 1.4 + Math.random() * 2,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.012,
      kind: Math.random() > 0.55 ? 'dust' : 'spark',
    });
  }
  if (particles.length > 260) particles.splice(0, particles.length - 260);
}

function rippleAt(index) {
  const { x, y } = cellCenter(index);
  ripples.push({ x, y, radius: 8, life: 420, max: 420, color: 'rgba(243, 230, 196, 0.85)' });
  if (ripples.length > 24) ripples.shift();
}

function showBanner(text) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerUntil = performance.now() + 880;
}

function hideBanner() {
  bannerEl.hidden = true;
  bannerUntil = 0;
}

function standing() {
  const score = counts(state);
  const tally = `黑 ${score.black}　白 ${score.white}`;
  const hand = history.length ? `第 ${history.length} 手。` : '';
  if (phase === 'intro') return `開局。${tally}`;
  if (state.winner === 3) return `和棋。${tally}`;
  if (state.winner === 1) return `黑子勝。${tally}`;
  if (state.winner === 2) return `白子勝。${tally}`;
  if (thinking) return `${hand}白子思考。${tally}`;
  const who = state.turn === 1 ? '黑子' : '白子';
  if (state.passed) return `${hand}${who}繼續，對方無子可下。${tally}`;
  const steps = legal(state.cells, state.turn).length;
  return `${hand}輪到${who}。可下 ${steps} 步。${tally}`;
}

function bumpCount(el, value, chip) {
  const text = String(value);
  if (el.textContent === text) return;
  el.textContent = text;
  chip.classList.remove('pop');
  void chip.offsetWidth;
  chip.classList.add('pop');
}

function bestCopy() {
  if (mode !== 'ai') return '';
  const rec = loadRec();
  const parts = [];
  if (rec.streak > 0) parts.push(`連勝 ${rec.streak}`);
  if (rec.best > 0) parts.push(`最佳 +${rec.best}`);
  return parts.join('　');
}

function fillVeil() {
  const score = counts(state);
  const end = phase === 'end';
  veil.hidden = phase === 'play';
  veil.classList.toggle('end', end);
  seal.hidden = !end;
  resultBox.hidden = !end;
  if (end) {
    const tie = state.winner === 3;
    kicker.textContent = '終局';
    veilTitle.textContent = tie ? '和棋' : state.winner === 1 ? '黑子勝' : '白子勝';
    sealText.textContent = tie ? '和' : state.winner === 1 ? '黑' : '白';
    const gap = Math.abs(score.black - score.white);
    if (tie) veilCopy.textContent = '黑白一樣多。';
    else if (mode === 'ai' && state.winner === 1) veilCopy.textContent = `你佔了較多的位子。相差 ${gap} 子。`;
    else if (mode === 'ai') veilCopy.textContent = `這盤白子更多。相差 ${gap} 子。`;
    else veilCopy.textContent = `相差 ${gap} 子。`;
    serveBtn.textContent = '再來一局';
    veilHint.textContent = mode === 'ai' ? '你執黑' : '同機對坐';
    resBlack.textContent = String(score.black);
    resWhite.textContent = String(score.white);
  } else {
    kicker.textContent = '對弈';
    veilTitle.textContent = '黑白棋';
    veilCopy.textContent = '夾住對方的棋子就翻面。不能翻的位子不能下。子多者勝。';
    serveBtn.textContent = '開局';
    veilHint.textContent = '淺色圓點是可以下的位置';
  }
  const best = bestCopy();
  bestLine.hidden = !best;
  bestLine.textContent = best;
  if (phase !== 'play') {
    card.classList.remove('in');
    void card.offsetWidth;
    card.classList.add('in');
  }
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function publish(extra) {
  const score = counts(state);
  bumpCount(blackCountEl, score.black, blackStat);
  bumpCount(whiteCountEl, score.white, whiteStat);
  let label = '待開';
  if (phase === 'end') label = state.winner === 3 ? '和棋' : state.winner === 1 ? '黑勝' : '白勝';
  else if (phase === 'play' && thinking) label = '思考';
  else if (phase === 'play' && state.passed) label = state.turn === 1 ? '黑續' : '白續';
  else if (phase === 'play') label = state.turn === 1 ? '黑方' : '白方';
  turnLabel.textContent = label;
  const activeBlack = phase === 'play' && !state.winner && state.turn === 1 && !thinking;
  const activeWhite = phase === 'play' && !state.winner && (state.turn === 2 || thinking);
  blackStat.classList.toggle('active', activeBlack);
  whiteStat.classList.toggle('active', activeWhite);
  whiteStat.classList.toggle('thinking', thinking);
  const humanTurn = phase === 'play' && !thinking && !state.winner && (mode === 'hot' || state.turn === 1);
  hintBtn.disabled = !humanTurn || !legal(state.cells, state.turn).length;
  undoBtn.disabled = phase === 'intro' || !history.length;
  const text = standing();
  statusEl.textContent = text;
  liveEl.textContent = extra ? `${extra}${text}` : text;
  document.body.dataset.phase = phase;
  document.body.dataset.turn = String(state.turn);
  document.body.dataset.thinking = thinking ? '1' : '0';
  document.body.dataset.winner = String(state.winner || 0);
  document.body.dataset.legal = state.winner || phase !== 'play' ? '' : legal(state.cells, state.turn).join(',');
  document.body.dataset.black = String(score.black);
  document.body.dataset.white = String(score.white);
  document.body.dataset.busy = busyAnim() ? '1' : '0';
  fillVeil();
}

function clearTimers() {
  window.clearTimeout(aiTimer);
  window.clearTimeout(endTimer);
}

function restart(intoPlay) {
  epoch += 1;
  clearTimers();
  hideBanner();
  state = createGame();
  history = [];
  thinking = false;
  recorded = false;
  snapshotBeforeRecord = null;
  lastIndex = -1;
  suggest = -1;
  hover = -1;
  cursor = 19;
  particles = [];
  ripples = [];
  floaters = [];
  shake = 0;
  phase = intoPlay ? 'play' : 'intro';
  resetDiscs();
  deal(intoPlay);
  publish();
  if (intoPlay) canvas.focus({ preventScroll: true });
}

function begin() {
  if (phase !== 'intro') return;
  unlock();
  phase = 'play';
  play('ui');
  canvas.focus({ preventScroll: true });
  publish();
}

function scheduleAI() {
  window.clearTimeout(aiTimer);
  if (mode !== 'ai' || phase !== 'play' || state.winner || state.turn !== 2) {
    thinking = false;
    return;
  }
  thinking = true;
  const gen = epoch;
  const kick = () => {
    if (gen !== epoch) return;
    if (mode !== 'ai' || phase !== 'play' || state.winner || state.turn !== 2) {
      thinking = false;
      publish();
      return;
    }
    if (busyAnim()) {
      aiTimer = window.setTimeout(kick, 32);
      return;
    }
    aiTimer = window.setTimeout(() => {
      if (gen !== epoch || mode !== 'ai' || phase !== 'play' || state.winner || state.turn !== 2) {
        thinking = false;
        publish();
        return;
      }
      const index = choose(state);
      thinking = false;
      if (index < 0) {
        publish();
        return;
      }
      commit(index);
    }, reduce ? 40 : 200);
  };
  kick();
}

function queueEnd() {
  window.clearTimeout(endTimer);
  const gen = epoch;
  const wait = () => {
    if (gen !== epoch) return;
    if (!state.winner || phase === 'intro') return;
    if (busyAnim()) {
      endTimer = window.setTimeout(wait, 32);
      return;
    }
    endTimer = window.setTimeout(() => {
      if (gen !== epoch || !state.winner || phase === 'intro') return;
      phase = 'end';
      hideBanner();
      recordResult();
      const kind = state.winner === 3 ? 'tie' : mode === 'ai' && state.winner === 2 ? 'lose' : 'win';
      play(kind);
      publish();
    }, reduce ? 20 : 280);
  };
  wait();
}

function recordResult() {
  if (recorded) return;
  recorded = true;
  if (mode !== 'ai' || !state.winner) return;
  const rec = loadRec();
  snapshotBeforeRecord = { ...rec };
  const score = counts(state);
  rec.games += 1;
  if (state.winner === 1) {
    rec.wins += 1;
    rec.streak += 1;
    rec.best = Math.max(rec.best, score.black - score.white);
  } else rec.streak = 0;
  saveRec(rec);
}

function commit(index) {
  const gained = flips(state.cells, index, state.turn);
  if (!gained.length || state.winner) return false;
  history.push(state);
  if (history.length > 120) history.shift();
  const actor = state.turn;
  state = place(state, index);
  thinking = false;
  lastIndex = index;
  suggest = -1;
  animateTo(state.cells, index, { sound: true });
  rippleAt(index);
  if (gained.length >= 5) shake = gained.length >= 8 ? 6 : 3.4;
  const spot = cellCenter(index);
  floaters.push({ x: spot.x, y: spot.y - 18, text: `+${gained.length}`, life: 860, max: 860 });
  if (floaters.length > 8) floaters.shift();
  if (state.passed && !state.winner) {
    showBanner(state.turn === 1 ? '黑方續下' : '白方續下');
    play('pass');
  } else showBanner(`翻了 ${gained.length} 子`);
  const file = 'abcdefgh'[index % 8];
  const rank = Math.floor(index / 8) + 1;
  const who = actor === 1 ? '黑' : '白';
  const lead = `${who}下在 ${file}${rank}，翻了 ${gained.length} 子。`;
  if (!state.winner && mode === 'ai' && state.turn === 2) thinking = true;
  publish(lead);
  if (state.winner) queueEnd();
  else if (mode === 'ai' && state.turn === 2) scheduleAI();
  return true;
}

function tryMove(index) {
  if (phase !== 'play' || state.winner || index < 0) return;
  if (thinking || busyAnim()) return;
  if (mode === 'ai' && state.turn !== 1) {
    play('deny');
    return;
  }
  if (!flips(state.cells, index, state.turn).length) {
    play('deny');
    denyIndex = index;
    denyUntil = performance.now() + 280;
    return;
  }
  cursor = index;
  commit(index);
}

function undo() {
  if (phase === 'intro' || !history.length) return;
  epoch += 1;
  clearTimers();
  thinking = false;
  if (mode === 'ai' && history[history.length - 1].turn === 2) history.pop();
  if (!history.length) {
    publish();
    return;
  }
  state = history.pop();
  phase = 'play';
  if (recorded && snapshotBeforeRecord) {
    saveRec(snapshotBeforeRecord);
    snapshotBeforeRecord = null;
  }
  recorded = false;
  suggest = -1;
  lastIndex = -1;
  hideBanner();
  animateTo(state.cells, -1, { stagger: reduce ? 0 : 16, dur: reduce ? 0 : 220, sound: false });
  play('undo');
  publish('已悔棋。');
}

function showHint() {
  if (hintBtn.disabled) return;
  const index = choose(state);
  if (index < 0) return;
  suggest = index;
  suggestUntil = performance.now() + 1800;
  cursor = index;
  keyNav = true;
  play('hint');
}

function moveCursor(key) {
  if (phase === 'intro') begin();
  let next = cursor;
  if (key === 'ArrowLeft' && cursor % 8 !== 0) next -= 1;
  if (key === 'ArrowRight' && cursor % 8 !== 7) next += 1;
  if (key === 'ArrowUp') next -= 8;
  if (key === 'ArrowDown') next += 8;
  if (next < 0 || next > 63) return;
  cursor = next;
  keyNav = true;
}

function setMode(next) {
  if (next !== 'ai' && next !== 'hot') return;
  if (next === mode) return;
  mode = next;
  for (const button of modeButtons) {
    const on = button.dataset.mode === mode;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  unlock();
  restart(phase !== 'intro');
}

function toggleMute() {
  unlock();
  setMuted(!isMuted());
  renderMute();
}

function indexFromPoint(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return -1;
  const x = ((clientX - rect.left) / rect.width) * VIEW;
  const y = ((clientY - rect.top) / rect.height) * VIEW;
  return indexAt(x, y);
}

function emit(now) {
  for (let i = 0; i < 64; i += 1) {
    const disc = discs[i];
    if (disc.kind === 'idle' || disc.emitted || now < disc.start) continue;
    const p = (now - disc.start) / disc.dur;
    const trigger = disc.kind === 'drop' ? 0.62 : 0.4;
    if (p < trigger) continue;
    disc.emitted = true;
    const { x, y } = cellCenter(i);
    const paint = disc.kind === 'away' ? disc.from : disc.to;
    const color = paint === 1 ? '#d5dae0' : '#f6f1e4';
    burst(x, y, color, disc.kind === 'drop' ? 12 : 8, disc.kind === 'drop' ? 0.16 : 0.1);
    if (disc.kind === 'spin') burst(x, y, '#e0c17a', 4, 0.08);
  }
}

function settle(now) {
  for (const disc of discs) {
    if (disc.kind !== 'idle' && now >= disc.start + disc.dur) {
      disc.kind = 'idle';
      disc.from = disc.to;
      disc.emitted = true;
    }
  }
}

function stepFX(dt) {
  for (const bit of particles) {
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 0.00085 * dt;
    bit.life -= dt;
    bit.rot += bit.vr * dt;
  }
  particles = particles.filter((bit) => bit.life > 0);
  for (const ripple of ripples) {
    ripple.life -= dt;
    ripple.radius += dt * 0.11;
  }
  ripples = ripples.filter((ripple) => ripple.life > 0);
  for (const floater of floaters) {
    floater.life -= dt;
    floater.y -= dt * 0.026;
  }
  floaters = floaters.filter((floater) => floater.life > 0);
  if (shake > 0) shake = Math.max(0, shake - dt * 0.012);
}

function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(w / VIEW, 0, 0, h / VIEW, 0, 0);
  ctx.imageSmoothingEnabled = true;
}

function frame(now) {
  const dt = Math.min(48, lastFrame ? now - lastFrame : 16);
  lastFrame = now;
  emit(now);
  settle(now);
  stepFX(dt);
  if (bannerUntil && now > bannerUntil) hideBanner();
  const busy = busyAnim(now) ? '1' : '0';
  if (document.body.dataset.busy !== busy) document.body.dataset.busy = busy;
  const rect = canvas.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    fit();
    const poses = discs.map((disc) => poseOf(disc, now));
    const suggestOn = suggest >= 0 && now < suggestUntil && phase === 'play';
    const locked = phase !== 'play' || thinking || !!state.winner || busyAnim(now) || (mode === 'ai' && state.turn !== 1);
    const hoverLegal = !locked && hover >= 0 && flips(state.cells, hover, state.turn).length ? hover : -1;
    const cursorLegal = !locked && keyNav && hoverLegal < 0 && flips(state.cells, cursor, state.turn).length ? cursor : -1;
    const previewIndex = hoverLegal >= 0 ? hoverLegal : cursorLegal;
    drawScene(ctx, {
      time: now,
      reduce,
      phase,
      poses,
      hints: locked ? [] : legal(state.cells, state.turn),
      preview: previewIndex >= 0 ? flips(state.cells, previewIndex, state.turn) : [],
      hover: previewIndex,
      hoverSide: previewIndex >= 0 ? state.turn : 0,
      suggest: suggestOn ? suggest : -1,
      suggestSide: state.turn,
      suggestFlips: suggestOn ? flips(state.cells, suggest, state.turn) : [],
      cursor,
      showCursor: keyNav,
      last: lastIndex,
      denyIndex: now < denyUntil ? denyIndex : -1,
      denyAlpha: now < denyUntil ? (denyUntil - now) / 280 : 0,
      particles,
      ripples,
      floaters,
      shake,
    });
  }
  requestAnimationFrame(frame);
}

canvas.addEventListener('pointerdown', (event) => {
  if (phase !== 'play') return;
  canvas.focus({ preventScroll: true });
  tryMove(indexFromPoint(event.clientX, event.clientY));
});

canvas.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return;
  hover = indexFromPoint(event.clientX, event.clientY);
});

canvas.addEventListener('pointerleave', () => {
  hover = -1;
});

canvas.addEventListener('contextmenu', (event) => event.preventDefault());

veil.addEventListener('pointerdown', (event) => {
  if (event.target.closest('.card')) return;
  if (phase === 'intro') begin();
});

serveBtn.addEventListener('click', () => {
  unlock();
  if (phase === 'intro') begin();
  else restart(true);
});

resetBtn.addEventListener('click', () => {
  unlock();
  restart(phase !== 'intro');
});

hintBtn.addEventListener('click', showHint);
undoBtn.addEventListener('click', undo);
muteBtn.addEventListener('click', toggleMute);

for (const button of modeButtons) {
  button.addEventListener('click', () => setMode(button.dataset.mode));
}

window.addEventListener('keydown', (event) => {
  const tag = event.target && event.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  const key = event.key;
  if (key === 'm' || key === 'M') {
    event.preventDefault();
    toggleMute();
    return;
  }
  if (key === 'r' || key === 'R') {
    event.preventDefault();
    unlock();
    restart(phase !== 'intro');
    return;
  }
  if (key === 'h' || key === 'H') {
    event.preventDefault();
    showHint();
    return;
  }
  if (key === 'u' || key === 'U') {
    event.preventDefault();
    undo();
    return;
  }
  if (key === '1') {
    setMode('ai');
    return;
  }
  if (key === '2') {
    setMode('hot');
    return;
  }
  if (phase === 'intro' && (key === 'Enter' || key === ' ')) {
    event.preventDefault();
    begin();
    return;
  }
  if (phase === 'end' && (key === 'Enter' || key === ' ')) {
    event.preventDefault();
    unlock();
    restart(true);
    return;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
    event.preventDefault();
    moveCursor(key);
    return;
  }
  if ((key === 'Enter' || key === ' ') && phase === 'play') {
    event.preventDefault();
    tryMove(cursor);
  }
});

renderMute();
resetDiscs();
deal(false);
publish();
requestAnimationFrame(frame);
