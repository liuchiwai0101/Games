import { NAMES, choose, kingInCheck, movesFrom, play, startGame } from './game.js';
import { isMuted, play as sfx, setMuted, unlock } from './audio.js';

const grid = document.querySelector('#grid');
const layer = document.querySelector('#layer');
const hints = document.querySelector('#hints');
const aim = document.querySelector('#aim');
const board = document.querySelector('#board');
const fxCanvas = document.querySelector('#fx');
const fx = fxCanvas.getContext('2d');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const plyEl = document.querySelector('#ply');
const redChip = document.querySelector('#redChip');
const blackChip = document.querySelector('#blackChip');
const redCaps = document.querySelector('#redCaps');
const blackCaps = document.querySelector('#blackCaps');
const veil = document.querySelector('#veil');
const card = veil.querySelector('.card');
const seal = document.querySelector('#seal');
const mark = document.querySelector('#mark');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const seatBtn = document.querySelector('#seat');
const bannerEl = document.querySelector('#banner');
const undoBtn = document.querySelector('#undo');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const modeButtons = [...document.querySelectorAll('.modes button')];

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const STOCK = { K: 1, R: 2, C: 2, H: 2, E: 2, A: 2, P: 5 };
const ORDER = ['R', 'C', 'H', 'E', 'A', 'P'];
const SIDE = { r: '紅', b: '黑' };

let mode = 'ai';
let seated = false;
let state = startGame();
let selected = null;
let last = null;
let thinking = false;
let thinkGen = 0;
let thinkTimer = 0;
let endTimer = 0;
let bannerTimer = 0;
let timeline = [];
let ids = blankIds();
let meta = new Map();
const nodes = new Map();
let seq = 0;
let drag = null;
let suppressClick = false;
let dealing = false;
let statusKey = '';
let capSig = '';
let dpr = 1;

const sparks = [];
const rings = [];
const floaters = [];
let raf = 0;
let lastTick = 0;

function blankIds() {
  return Array.from({ length: 10 }, () => Array(9).fill(0));
}

function hasKing(boardState, side) {
  for (let y = 0; y < 10; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      const piece = boardState[y][x];
      if (piece && piece.side === side && piece.type === 'K') return true;
    }
  }
  return false;
}

function checked(side) {
  return hasKing(state.board, side) && kingInCheck(state.board, side);
}

function canControl(x, y) {
  if (!seated || state.winner || thinking || veilIsEnd()) return false;
  const piece = state.board[y]?.[x];
  if (!piece || piece.side !== state.turn) return false;
  if (mode === 'ai' && state.turn !== 'r') return false;
  return true;
}

function veilIsEnd() {
  return veil.classList.contains('end') && !veil.hidden;
}

function announce(text) {
  liveEl.textContent = text;
}

function bump(el) {
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function riseCard() {
  card.classList.remove('in');
  void card.offsetWidth;
  card.classList.add('in');
}

function flash(text, hot) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('hot', hot);
  bannerEl.classList.remove('in');
  void bannerEl.offsetWidth;
  bannerEl.classList.add('in');
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    bannerEl.hidden = true;
  }, reduce ? 600 : 1100);
}

function renderMute() {
  const muted = isMuted();
  muteBtn.classList.toggle('is-muted', muted);
  muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteBtn.setAttribute('aria-label', muted ? '開啟聲音' : '關閉聲音');
}

function showIntro() {
  window.clearTimeout(endTimer);
  veil.hidden = false;
  veil.classList.remove('end');
  seal.hidden = true;
  seal.classList.remove('stamp');
  mark.hidden = false;
  kicker.textContent = '楚河漢界';
  veilTitle.textContent = '中國象棋';
  veilCopy.textContent = mode === 'ai'
    ? '紅方先走，你執紅。可改同機，兩人對坐。'
    : '紅方先走，兩人輪流。點子或拖子走棋。';
  seatBtn.textContent = '入座';
  veilHint.textContent = '點子，或拖到目的地';
  riseCard();
}

function hideVeil() {
  veil.hidden = true;
  veil.classList.remove('end');
  seal.hidden = true;
}

function showEnd() {
  window.clearTimeout(endTimer);
  const wait = reduce ? 0 : 460;
  endTimer = window.setTimeout(() => {
    const winRed = state.winner === 'r';
    const loser = winRed ? 'b' : 'r';
    const gone = !hasKing(state.board, loser);
    veil.hidden = false;
    veil.classList.add('end');
    mark.hidden = true;
    seal.hidden = false;
    seal.classList.remove('stamp');
    void seal.offsetWidth;
    seal.classList.add('stamp');
    kicker.textContent = '終局';
    veilTitle.textContent = winRed ? '紅方勝' : '黑方勝';
    veilCopy.textContent = gone ? '將帥被擒。' : (kingInCheck(state.board, loser) ? '將死。' : '困斃。無路可走。');
    seatBtn.textContent = '再戰';
    veilHint.textContent = '紅方先走';
    riseCard();
    paintHud();
  }, wait);
}

function setStatus() {
  let key = 'seat';
  if (seated && state.winner === 'r') key = 'wr';
  else if (seated && state.winner === 'b') key = 'wb';
  else if (seated && checked(state.turn)) key = thinking ? `think-check-${state.turn}` : `check-${state.turn}`;
  else if (seated && thinking) key = 'think';
  else if (seated) key = `turn-${state.turn}`;
  if (key === statusKey) return;
  statusKey = key;
  statusEl.replaceChildren();
  if (key === 'think') {
    statusEl.append('黑方思量');
    const dots = document.createElement('span');
    dots.className = 'dots';
    dots.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
    statusEl.append(dots);
    return;
  }
  const text = {
    seat: '紅方先走',
    wr: '紅方勝',
    wb: '黑方勝',
    'check-r': '將軍，輪到紅方',
    'check-b': '將軍，輪到黑方',
    'think-check-b': '將軍，黑方思量',
    'think-check-r': '將軍，紅方思量',
    'turn-r': '輪到紅方',
    'turn-b': '輪到黑方',
  }[key];
  statusEl.textContent = text;
}

function capturedList(side) {
  const opp = side === 'r' ? 'b' : 'r';
  const have = { K: 0, R: 0, C: 0, H: 0, E: 0, A: 0, P: 0 };
  for (let y = 0; y < 10; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      const piece = state.board[y][x];
      if (piece && piece.side === opp) have[piece.type] += 1;
    }
  }
  const list = [];
  for (const type of ORDER) {
    const missing = STOCK[type] - have[type];
    for (let i = 0; i < missing; i += 1) list.push(type);
  }
  return list;
}

function paintCaps() {
  const red = capturedList('r');
  const black = capturedList('b');
  const sig = `${red.join('')}|${black.join('')}`;
  if (sig === capSig) return;
  capSig = sig;
  const fill = (el, side, types) => {
    const frag = document.createDocumentFragment();
    const opp = side === 'r' ? 'b' : 'r';
    for (const type of types) {
      const disc = document.createElement('i');
      disc.className = `mini ${opp}`;
      disc.textContent = NAMES[opp][type];
      frag.append(disc);
    }
    el.replaceChildren(frag);
  };
  fill(redCaps, 'r', red);
  fill(blackCaps, 'b', black);
}

function paintHud() {
  const step = String(Math.max(0, timeline.length - 1));
  if (plyEl.textContent !== step) {
    plyEl.textContent = step;
    bump(plyEl);
  }
  const liveRed = seated && !state.winner && state.turn === 'r' && !thinking;
  const liveBlack = seated && !state.winner && (state.turn === 'b' || thinking);
  redChip.classList.toggle('live', liveRed);
  blackChip.classList.toggle('live', liveBlack);
  paintCaps();
  setStatus();
  board.classList.toggle('incheck', seated && !state.winner && checked(state.turn));
  undoBtn.disabled = !seated || timeline.length < 2;
}

function paintHints() {
  hints.replaceChildren();
  if (last) {
    for (const [x, y, kind] of [[last.fx, last.fy, 'from'], [last.tx, last.ty, 'to']]) {
      const markSq = document.createElement('i');
      markSq.className = `sq ${kind}`;
      markSq.style.left = `${(x / 8) * 100}%`;
      markSq.style.top = `${(y / 9) * 100}%`;
      hints.append(markSq);
    }
  }
  if (!selected || state.winner || thinking || veilIsEnd()) return;
  for (const move of movesFrom(state, selected[0], selected[1])) {
    const target = state.board[move[3]][move[2]];
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = target ? 'dot take' : 'dot';
    dot.style.left = `${(move[2] / 8) * 100}%`;
    dot.style.top = `${(move[3] / 9) * 100}%`;
    dot.dataset.x = String(move[2]);
    dot.dataset.y = String(move[3]);
    dot.setAttribute('aria-label', target ? `吃${NAMES[target.side][target.type]}` : '走到此處');
    hints.append(dot);
  }
}

function killNode(node, id) {
  node.classList.add('die');
  node.classList.remove('lift', 'drag', 'ready', 'on');
  const finish = () => {
    if (!node.classList.contains('die')) return;
    node.remove();
    if (nodes.get(id) === node) nodes.delete(id);
  };
  const timer = window.setTimeout(finish, 420);
  node.addEventListener('animationend', (event) => {
    if (event.animationName !== 'crush') return;
    window.clearTimeout(timer);
    finish();
  });
}

function render() {
  const alive = new Set();
  let order = 0;
  for (let y = 0; y < 10; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      const id = ids[y][x];
      if (!id) continue;
      alive.add(id);
      let node = nodes.get(id);
      const born = !node;
      const info = meta.get(id);
      if (!node) {
        node = document.createElement('button');
        node.type = 'button';
        node.dataset.id = String(id);
        node.textContent = NAMES[info.side][info.type];
        node.addEventListener('animationend', (event) => {
          if (event.animationName === 'arrive' || event.animationName === 'revive') {
            node.classList.remove('enter', 'revive');
          }
        });
        nodes.set(id, node);
      }
      const keep = drag && drag.moved && drag.el === node;
      if (!keep) {
        node.style.left = `${(x / 8) * 100}%`;
        node.style.top = `${(y / 9) * 100}%`;
      }
      node.dataset.x = String(x);
      node.dataset.y = String(y);
      const classes = ['piece', info.side];
      const on = selected && selected[0] === x && selected[1] === y;
      if (on) classes.push('on', 'lift');
      if (last && last.tx === x && last.ty === y) classes.push('moved');
      if (canControl(x, y)) classes.push('ready');
      if (info.type === 'K' && checked(info.side) && (state.winner || info.side === state.turn)) classes.push('warn');
      if (keep) classes.push('drag', 'lift');
      if (node.classList.contains('enter')) classes.push('enter');
      if (node.classList.contains('revive')) classes.push('revive');
      if (node.classList.contains('nope')) classes.push('nope');
      if (born && dealing) {
        classes.push('enter');
        node.style.setProperty('--d', String(order));
      } else if (born) classes.push('revive');
      if (node.classList.contains('die')) classes.push('revive');
      node.className = classes.join(' ');
      const label = `${SIDE[info.side]}${NAMES[info.side][info.type]}`;
      node.setAttribute('aria-label', label);
      node.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (born) layer.append(node);
      order += 1;
    }
  }
  for (const [id, node] of nodes) {
    if (!alive.has(id) && !node.classList.contains('die')) killNode(node, id);
  }
  paintHints();
  paintHud();
}

function pushHist() {
  timeline.push({
    state,
    ids: ids.map((row) => row.slice()),
    meta: [...meta.entries()],
    last: last ? { ...last } : null,
  });
}

function cancelThink() {
  thinkGen += 1;
  window.clearTimeout(thinkTimer);
  thinking = false;
}

function boot(next = startGame()) {
  cancelThink();
  window.clearTimeout(endTimer);
  drag = null;
  aim.hidden = true;
  selected = null;
  last = null;
  state = next;
  ids = blankIds();
  meta = new Map();
  for (const node of nodes.values()) node.remove();
  nodes.clear();
  seq = 0;
  bannerEl.hidden = true;
  board.classList.remove('incheck', 'shake');
  statusKey = '';
  capSig = '';
  for (let y = 0; y < 10; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      const piece = state.board[y][x];
      if (!piece) continue;
      const id = ++seq;
      ids[y][x] = id;
      meta.set(id, { side: piece.side, type: piece.type });
    }
  }
  timeline = [];
  pushHist();
  dealing = true;
  layer.classList.add('prep');
  render();
  dealing = false;
  requestAnimationFrame(() => layer.classList.remove('prep'));
}

function restore(snap) {
  state = snap.state;
  ids = snap.ids.map((row) => row.slice());
  meta = new Map(snap.meta);
  last = snap.last ? { ...snap.last } : null;
  selected = null;
  thinking = false;
  statusKey = '';
  render();
}

function undo() {
  if (!seated || timeline.length < 2) return;
  const wasThinking = thinking;
  cancelThink();
  window.clearTimeout(endTimer);
  let steps = 1;
  if (mode === 'ai' && !wasThinking && state.turn === 'r' && !state.winner) steps = 2;
  if (timeline.length - 1 < steps) steps = timeline.length - 1;
  if (steps < 1) return;
  unlock();
  for (let i = 0; i < steps; i += 1) timeline.pop();
  restore(timeline[timeline.length - 1]);
  hideVeil();
  sfx('move');
  announce('悔棋。');
  armAi();
  render();
}

function squareFromPoint(clientX, clientY) {
  const rect = grid.getBoundingClientRect();
  const x = Math.round(((clientX - rect.left) / rect.width) * 8);
  const y = Math.round(((clientY - rect.top) / rect.height) * 9);
  return [Math.max(0, Math.min(8, x)), Math.max(0, Math.min(9, y))];
}

function squarePoint(x, y) {
  const boardRect = board.getBoundingClientRect();
  const gridRect = grid.getBoundingClientRect();
  return {
    x: gridRect.left - boardRect.left + (x / 8) * gridRect.width,
    y: gridRect.top - boardRect.top + (y / 9) * gridRect.height,
  };
}

function shake() {
  if (reduce) return;
  board.classList.remove('shake');
  void board.offsetWidth;
  board.classList.add('shake');
}

function kick() {
  if (raf) return;
  lastTick = performance.now();
  raf = requestAnimationFrame(tick);
}

function burst(pt) {
  const colors = ['#f7f1e4', '#e7d3a4', '#f0d090', '#c23a32', '#2a241c'];
  const count = reduce ? 6 : 22;
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 70 + Math.random() * 160;
    sparks.push({
      x: pt.x,
      y: pt.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 20,
      life: 1,
      decay: 0.7 + Math.random() * 0.45,
      size: 2.4 + Math.random() * 3.6,
      color: colors[i % colors.length],
      chip: Math.random() > 0.45,
      g: 30,
    });
  }
  kick();
}

function dust(pt) {
  if (reduce) return;
  for (let i = 0; i < 8; i += 1) {
    sparks.push({
      x: pt.x,
      y: pt.y,
      vx: (Math.random() - 0.5) * 80,
      vy: (Math.random() - 0.7) * 70,
      life: 1,
      decay: 1.8 + Math.random(),
      size: 1.6 + Math.random() * 2,
      color: '#a87a45',
      chip: false,
      g: 160,
    });
  }
  kick();
}

function ring(pt, color) {
  if (reduce) return;
  rings.push({ x: pt.x, y: pt.y, r: 10, life: 1, color });
  kick();
}

function floater(pt, text, side) {
  if (reduce) return;
  floaters.push({
    x: pt.x,
    y: pt.y,
    text,
    life: 1,
    color: side === 'r' ? '#a61b16' : '#1a1a1a',
  });
  kick();
}

function tick(now) {
  const dt = Math.min(0.034, (now - lastTick) / 1000);
  lastTick = now;
  const w = fxCanvas.width;
  const h = fxCanvas.height;
  fx.clearRect(0, 0, w, h);
  fx.save();
  fx.scale(dpr, dpr);
  for (let i = sparks.length - 1; i >= 0; i -= 1) {
    const spark = sparks[i];
    spark.life -= spark.decay * dt;
    spark.vy += spark.g * dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    if (spark.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    fx.globalAlpha = Math.max(0, spark.life);
    fx.fillStyle = spark.color;
    if (spark.chip) {
      fx.fillRect(spark.x, spark.y, spark.size * 1.6, spark.size);
    } else {
      fx.beginPath();
      fx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
      fx.fill();
    }
  }
  for (let i = rings.length - 1; i >= 0; i -= 1) {
    const item = rings[i];
    item.life -= dt * 1.4;
    item.r += 90 * dt;
    if (item.life <= 0) {
      rings.splice(i, 1);
      continue;
    }
    fx.globalAlpha = Math.max(0, item.life);
    fx.strokeStyle = item.color;
    fx.lineWidth = 2;
    fx.beginPath();
    fx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
    fx.stroke();
  }
  fx.font = '700 22px "Noto Serif TC", "WenQuanYi Micro Hei", serif';
  fx.textAlign = 'center';
  fx.textBaseline = 'middle';
  for (let i = floaters.length - 1; i >= 0; i -= 1) {
    const item = floaters[i];
    item.life -= dt * 0.9;
    item.y -= 28 * dt;
    if (item.life <= 0) {
      floaters.splice(i, 1);
      continue;
    }
    fx.globalAlpha = Math.max(0, item.life);
    fx.fillStyle = 'rgba(246, 236, 214, 0.94)';
    fx.beginPath();
    fx.arc(item.x, item.y, 13, 0, Math.PI * 2);
    fx.fill();
    fx.fillStyle = item.color;
    fx.fillText(item.text, item.x, item.y + 1);
  }
  fx.restore();
  if (sparks.length || rings.length || floaters.length) raf = requestAnimationFrame(tick);
  else raf = 0;
}

function resizeFx() {
  const rect = board.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  fxCanvas.width = Math.max(1, Math.round(rect.width * dpr));
  fxCanvas.height = Math.max(1, Math.round(rect.height * dpr));
}

function armAi() {
  if (mode !== 'ai' || state.turn !== 'b' || state.winner || !seated) return;
  const gen = ++thinkGen;
  thinking = true;
  thinkTimer = window.setTimeout(() => {
    if (gen !== thinkGen) return;
    const reply = choose(state);
    if (gen !== thinkGen) return;
    thinking = false;
    if (!reply) {
      render();
      return;
    }
    commit(reply);
  }, reduce ? 20 : 520);
}

function commit(move) {
  if (thinking || state.winner || !seated) return;
  const [fx0, fy, tx, ty] = move;
  const captured = state.board[ty][tx];
  const mover = state.board[fy][fx0];
  const next = play(state, fx0, fy, tx, ty);
  if (next === state) {
    sfx('illegal');
    return;
  }
  const id = ids[fy][fx0];
  ids[fy][fx0] = 0;
  ids[ty][tx] = id;
  state = next;
  selected = null;
  last = { fx: fx0, fy, tx, ty };
  pushHist();
  armAi();
  render();
  const point = squarePoint(tx, ty);
  if (captured) {
    burst(point);
    floater(point, NAMES[captured.side][captured.type], captured.side);
    sfx('capture');
  } else {
    dust(point);
    sfx('move');
  }
  const gaveCheck = !state.winner && checked(state.turn);
  const who = `${SIDE[mover.side]}${NAMES[mover.side][mover.type]}`;
  let line = captured ? `${who}吃${SIDE[captured.side]}${NAMES[captured.side][captured.type]}` : `${who}移動`;
  if (state.winner) {
    sfx('win');
    shake();
    ring(point, '#e4c27a');
    line += state.winner === 'r' ? '。紅方勝' : '。黑方勝';
    announce(line);
    showEnd();
    return;
  }
  if (gaveCheck) {
    sfx('check');
    shake();
    ring(point, '#c23a32');
    flash('將軍', true);
    line += '。將軍';
  } else if (captured) {
    flash(`吃${NAMES[captured.side][captured.type]}`, false);
  }
  line += state.turn === 'r' ? '。輪到紅方' : '。輪到黑方';
  announce(line);
}

function onPiece(x, y, el) {
  if (!seated || veilIsEnd()) return;
  if (state.winner || thinking) return;
  if (selected && !(selected[0] === x && selected[1] === y)) {
    const hit = movesFrom(state, selected[0], selected[1]).find((move) => move[2] === x && move[3] === y);
    if (hit) {
      unlock();
      commit(hit);
      return;
    }
  }
  if (!canControl(x, y)) {
    if (el) {
      el.classList.remove('nope');
      void el.offsetWidth;
      el.classList.add('nope');
      window.setTimeout(() => el.classList.remove('nope'), 300);
    }
    sfx('illegal');
    return;
  }
  unlock();
  if (selected && selected[0] === x && selected[1] === y) {
    selected = null;
    sfx('select');
  } else {
    selected = [x, y];
    sfx(movesFrom(state, x, y).length ? 'select' : 'illegal');
  }
  render();
}

function aimAt(x, y, legal, take) {
  if (!legal) {
    aim.hidden = true;
    return;
  }
  aim.hidden = false;
  aim.style.left = `${(x / 8) * 100}%`;
  aim.style.top = `${(y / 9) * 100}%`;
  aim.classList.toggle('take', take);
}

grid.addEventListener('pointerdown', (event) => {
  if (event.button > 0) return;
  const piece = event.target.closest('.piece');
  if (!piece || piece.classList.contains('die')) return;
  const x = Number(piece.dataset.x);
  const y = Number(piece.dataset.y);
  if (!canControl(x, y)) return;
  drag = { x, y, px: event.clientX, py: event.clientY, el: piece, moved: false };
  try { piece.setPointerCapture(event.pointerId); } catch { /* ignore */ }
});

grid.addEventListener('pointermove', (event) => {
  if (!drag) return;
  const dist = Math.hypot(event.clientX - drag.px, event.clientY - drag.py);
  if (!drag.moved) {
    if (dist < 8) return;
    drag.moved = true;
    selected = [drag.x, drag.y];
    render();
  }
  const rect = grid.getBoundingClientRect();
  drag.el.style.left = `${((event.clientX - rect.left) / rect.width) * 100}%`;
  drag.el.style.top = `${((event.clientY - rect.top) / rect.height) * 100}%`;
  const [hx, hy] = squareFromPoint(event.clientX, event.clientY);
  const legal = movesFrom(state, drag.x, drag.y).find((move) => move[2] === hx && move[3] === hy);
  aimAt(hx, hy, Boolean(legal), Boolean(legal && state.board[hy][hx]));
});

function endDrag(event) {
  if (!drag) return;
  const current = drag;
  drag = null;
  aim.hidden = true;
  if (!current.moved) return;
  suppressClick = true;
  current.el.classList.remove('drag');
  void current.el.offsetWidth;
  const [hx, hy] = squareFromPoint(event.clientX, event.clientY);
  const legal = movesFrom(state, current.x, current.y).find((move) => move[2] === hx && move[3] === hy);
  unlock();
  if (legal) commit(legal);
  else {
    selected = [current.x, current.y];
    render();
    if (hx !== current.x || hy !== current.y) sfx('illegal');
  }
}

grid.addEventListener('pointerup', endDrag);
grid.addEventListener('pointercancel', () => {
  if (!drag) return;
  drag = null;
  aim.hidden = true;
  render();
});

grid.addEventListener('click', (event) => {
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  if (!seated || veilIsEnd()) return;
  const dot = event.target.closest('.dot');
  if (dot && selected && !thinking && !state.winner) {
    unlock();
    commit([selected[0], selected[1], Number(dot.dataset.x), Number(dot.dataset.y)]);
    return;
  }
  const piece = event.target.closest('.piece');
  if (piece && !piece.classList.contains('die')) {
    onPiece(Number(piece.dataset.x), Number(piece.dataset.y), piece);
    return;
  }
  if (!selected || thinking || state.winner) return;
  const [x, y] = squareFromPoint(event.clientX, event.clientY);
  const hit = movesFrom(state, selected[0], selected[1]).find((move) => move[2] === x && move[3] === y);
  if (!hit) return;
  unlock();
  commit(hit);
});

grid.addEventListener('contextmenu', (event) => event.preventDefault());

seatBtn.addEventListener('click', () => {
  unlock();
  if (!seated) {
    seated = true;
    hideVeil();
    sfx('start');
    announce(mode === 'ai' ? '開局。紅方先走，你執紅。' : '開局。紅方先走。');
    paintHud();
    return;
  }
  boot(startGame());
  hideVeil();
  sfx('start');
  announce('再戰。紅方先走。');
});

resetBtn.addEventListener('click', () => {
  unlock();
  boot(startGame());
  if (seated) {
    hideVeil();
    sfx('start');
    announce('重新開局。紅方先走。');
  } else showIntro();
});

undoBtn.addEventListener('click', () => undo());

muteBtn.addEventListener('click', () => {
  unlock();
  setMuted(!isMuted());
  renderMute();
});

for (const button of modeButtons) {
  button.addEventListener('click', () => {
    if (button.dataset.mode === mode) return;
    mode = button.dataset.mode;
    for (const other of modeButtons) {
      const on = other === button;
      other.classList.toggle('on', on);
      other.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    unlock();
    boot(startGame());
    if (seated) {
      hideVeil();
      flash(mode === 'ai' ? '對電腦' : '同機', false);
      announce(mode === 'ai' ? '改為對電腦。紅方先走。' : '改為同機。紅方先走。');
    } else showIntro();
  });
}

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === 'm') {
    event.preventDefault();
    unlock();
    setMuted(!isMuted());
    renderMute();
  } else if (key === 'u') {
    event.preventDefault();
    undo();
  } else if (key === 'r') {
    event.preventDefault();
    resetBtn.click();
  } else if (event.key === 'Escape') {
    selected = null;
    render();
  } else if (event.key === 'Enter' && !veil.hidden) {
    event.preventDefault();
    seatBtn.click();
  }
});

new ResizeObserver(resizeFx).observe(board);
window.addEventListener('resize', resizeFx);

renderMute();
boot(startGame());
showIntro();
resizeFx();
announce('中國象棋。楚河漢界，紅方先走。');
