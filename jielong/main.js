import {
  SUITS,
  createGame,
  draw,
  isRed,
  moveTableau,
  moveTableauToFoundation,
  moveWasteToFoundation,
  moveWasteToTableau,
  rankLabel,
} from './game.js';
import { isMuted, play, setMuted, unlock } from './audio.js';

const MARK = { S: '♠', H: '♥', D: '♦', C: '♣' };
const NAME = { S: '黑桃', H: '紅心', D: '方塊', C: '梅花' };
const COURT = { 11: ['侍', 'J'], 12: ['后', 'Q'], 13: ['王', 'K'] };
const PIPS = {
  1: [[50, 48]],
  2: [[50, 34], [50, 66, 1]],
  3: [[50, 32], [50, 50], [50, 68, 1]],
  4: [[34, 34], [66, 34], [34, 66, 1], [66, 66, 1]],
  5: [[34, 34], [66, 34], [50, 50], [34, 66, 1], [66, 66, 1]],
  6: [[34, 32], [66, 32], [34, 50], [66, 50], [34, 68, 1], [66, 68, 1]],
  7: [[34, 30], [66, 30], [50, 42], [34, 52], [66, 52], [34, 70, 1], [66, 70, 1]],
  8: [[34, 28], [66, 28], [50, 40], [34, 50], [66, 50], [50, 60, 1], [34, 72, 1], [66, 72, 1]],
  9: [[34, 28], [66, 28], [34, 40], [66, 40], [50, 50], [34, 60, 1], [66, 60, 1], [34, 72, 1], [66, 72, 1]],
  10: [[34, 26], [66, 26], [50, 36], [34, 44], [66, 44], [34, 56, 1], [66, 56, 1], [50, 64, 1], [34, 74, 1], [66, 74, 1]],
};

const board = document.querySelector('#board');
const felt = document.querySelector('#felt');
const veil = document.querySelector('#veil');
const seal = document.querySelector('#seal');
const kicker = document.querySelector('#kicker');
const veilTitle = document.querySelector('#veilTitle');
const veilCopy = document.querySelector('#veilCopy');
const veilHint = document.querySelector('#veilHint');
const resultScore = document.querySelector('#resultScore');
const bestLine = document.querySelector('#bestLine');
const dealBtn = document.querySelector('#deal');
const bannerEl = document.querySelector('#banner');
const statusEl = document.querySelector('#status');
const liveEl = document.querySelector('#live');
const scoreEl = document.querySelector('#score');
const scoreStat = document.querySelector('#scoreStat');
const timeEl = document.querySelector('#time');
const movesEl = document.querySelector('#moves');
const stockEl = document.querySelector('#stockCount');
const undoBtn = document.querySelector('#undo');
const hintBtn = document.querySelector('#hint');
const muteBtn = document.querySelector('#mute');
const resetBtn = document.querySelector('#reset');
const fxCanvas = document.querySelector('#fx');
const fxCtx = fxCanvas.getContext('2d');

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const keyOf = (card) => `${card.suit}${card.rank}`;

let state = null;
let selection = null;
let history = [];
let mode = 'intro';
let score = 0;
let moves = 0;
let recycles = 0;
let elapsed = 0;
let clock = 0;
let clockOrigin = 0;
let best = 0;
let celebrated = false;
let holdAuto = false;
let dealToken = 0;
let autoTimer = 0;
let bannerTimer = 0;
let pointer = null;
let justDragged = false;
let lastTap = { key: '', time: 0 };
let landedKey = '';

try {
  best = Number(localStorage.getItem('jielong-best') || 0) || 0;
} catch {
  best = 0;
}

const sparks = [];
const motes = Array.from({ length: reduce ? 0 : 14 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.8 + Math.random() * 1.5,
  vy: 0.012 + Math.random() * 0.02,
  vx: -0.006 + Math.random() * 0.012,
  a: 0.15 + Math.random() * 0.28,
}));
let fxLast = 0;

function sequenceOk(pile, index) {
  if (!pile[index]?.up) return false;
  for (let i = index; i < pile.length - 1; i += 1) {
    const current = pile[i];
    const next = pile[i + 1];
    if (!next.up || isRed(current.suit) === isRed(next.suit) || current.rank !== next.rank + 1) return false;
  }
  return true;
}

function ups(snapshot) {
  return snapshot.tableau.reduce((sum, pile) => sum + pile.filter((card) => card.up).length, 0);
}

function formatTime(total) {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function status(text, live = text) {
  statusEl.textContent = text;
  liveEl.textContent = live;
}

function banner(text, hot = false) {
  bannerEl.hidden = false;
  bannerEl.textContent = text;
  bannerEl.classList.toggle('hot', hot);
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    bannerEl.hidden = true;
  }, 900);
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
}

function syncChrome() {
  document.body.dataset.mode = mode;
  document.body.classList.toggle('is-busy', mode === 'deal' || mode === 'auto');
  undoBtn.disabled = !history.length || mode === 'deal' || mode === 'intro';
  hintBtn.disabled = mode !== 'play';
  scoreEl.textContent = String(score);
  scoreStat.classList.toggle('debt', score < 0);
  movesEl.textContent = String(moves);
  timeEl.textContent = formatTime(elapsed);
  stockEl.textContent = state ? String(state.stock.length) : '—';
  bestLine.textContent = `最佳 ${best}`;
}

function startClock() {
  clockOrigin = performance.now() - elapsed * 1000;
  window.clearInterval(clock);
  clock = window.setInterval(() => {
    if (mode !== 'play' && mode !== 'auto') return;
    const next = Math.floor((performance.now() - clockOrigin) / 1000);
    if (next !== elapsed) {
      elapsed = next;
      timeEl.textContent = formatTime(elapsed);
    }
  }, 250);
}

function cardNode(card, extra = '') {
  const button = document.createElement('button');
  button.type = 'button';
  const up = Boolean(card.up);
  button.className = `card ${isRed(card.suit) ? 'red' : 'black'} ${up ? 'up' : 'down'} ${extra}`.trim();
  button.dataset.key = keyOf(card);
  button.dataset.suit = card.suit;
  button.dataset.rank = String(card.rank);
  button.dataset.up = up ? '1' : '0';
  button.setAttribute('aria-label', up ? `${NAME[card.suit]} ${rankLabel(card.rank)}` : '蓋住的牌');
  if (!up) {
    const medal = document.createElement('span');
    medal.className = 'medallion';
    medal.textContent = '龍';
    button.append(medal);
    return button;
  }
  const mark = MARK[card.suit];
  const rank = rankLabel(card.rank);
  const corner = (place) => {
    const node = document.createElement('span');
    node.className = `corner ${place}`;
    const label = document.createElement('b');
    label.textContent = rank;
    const suit = document.createElement('i');
    suit.textContent = mark;
    node.append(label, suit);
    return node;
  };
  button.append(corner('tl'), corner('br'));
  if (COURT[card.rank]) {
    const court = document.createElement('span');
    court.className = 'court';
    const face = document.createElement('b');
    face.textContent = COURT[card.rank][0];
    const letter = document.createElement('small');
    letter.textContent = COURT[card.rank][1];
    court.append(face, letter);
    button.append(court);
  } else {
    const pips = document.createElement('span');
    pips.className = 'pips';
    for (const [x, y, flip] of PIPS[card.rank] || PIPS[1]) {
      const pip = document.createElement('i');
      pip.textContent = mark;
      pip.style.left = `${x}%`;
      pip.style.top = `${y}%`;
      if (flip) pip.className = 'flip';
      pips.append(pip);
    }
    button.append(pips);
  }
  return button;
}

function emptySlot(label, className, aria) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `slot ${className}`.trim();
  button.textContent = label;
  button.setAttribute('aria-label', aria);
  return button;
}

function paintIntro() {
  board.replaceChildren();
  const top = document.createElement('div');
  top.className = 'toprow';
  const stockPile = document.createElement('div');
  stockPile.className = 'pile';
  const stock = cardNode({ suit: 'S', rank: 1, up: false });
  stock.classList.add('can-draw');
  stock.dataset.action = 'stock';
  stock.removeAttribute('data-key');
  stock.setAttribute('aria-label', '發牌');
  stockPile.append(stock);
  const wastePile = document.createElement('div');
  wastePile.className = 'pile';
  const waste = document.createElement('div');
  waste.className = 'slot';
  wastePile.append(waste);
  top.append(stockPile, wastePile, Object.assign(document.createElement('div'), { className: 'spacer' }));
  for (const suit of SUITS) {
    const pile = document.createElement('div');
    pile.className = 'pile';
    const slot = emptySlot(MARK[suit], isRed(suit) ? 'red' : 'black', `空的${NAME[suit]}堆`);
    slot.disabled = true;
    pile.append(slot);
    top.append(pile);
  }
  const columns = document.createElement('div');
  columns.className = 'columns';
  for (let col = 0; col < 7; col += 1) {
    const pile = document.createElement('div');
    pile.className = 'pile';
    const slot = emptySlot('K', '', '空列');
    slot.disabled = true;
    pile.append(slot);
    columns.append(pile);
  }
  board.append(top, columns);
}

function paintBoard() {
  board.replaceChildren();
  const top = document.createElement('div');
  top.className = 'toprow';
  const stockPile = document.createElement('div');
  stockPile.className = 'pile';
  stockPile.dataset.drop = 'stock';
  let stock;
  if (state.stock.length) {
    stock = cardNode({ suit: 'S', rank: 1, up: false }, 'can-draw');
    const count = document.createElement('em');
    count.className = 'count';
    count.textContent = String(state.stock.length);
    stock.append(count);
    stock.setAttribute('aria-label', `牌堆，還有 ${state.stock.length} 張`);
  } else if (state.waste.length) {
    stock = emptySlot('↻', 'recycle can-draw', '重洗牌堆');
  } else {
    stock = emptySlot('', '', '牌堆已空');
  }
  stock.dataset.action = 'stock';
  stock.removeAttribute('data-key');
  stockPile.append(stock);

  const wastePile = document.createElement('div');
  wastePile.className = 'pile waste';
  wastePile.dataset.drop = 'waste';
  if (state.waste.length) {
    const card = state.waste.at(-1);
    const button = cardNode(card, state.waste.length > 1 ? 'has-pile' : '');
    if (selection?.kind === 'waste') {
      button.classList.add('is-selected');
      button.setAttribute('aria-pressed', 'true');
    }
    button.dataset.action = 'waste';
    wastePile.append(button);
  } else {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.setAttribute('aria-label', '翻開的牌');
    wastePile.append(slot);
  }

  const spacer = document.createElement('div');
  spacer.className = 'spacer';
  top.append(stockPile, wastePile, spacer);

  for (const suit of SUITS) {
    const pile = document.createElement('div');
    pile.className = 'pile';
    pile.dataset.drop = 'foundation';
    pile.dataset.suit = suit;
    const cards = state.foundations[suit];
    if (cards.length) {
      const button = cardNode(cards.at(-1), cards.length === 13 ? 'done' : '');
      if (landedKey && landedKey === keyOf(cards.at(-1))) button.classList.add('land');
      button.dataset.action = 'foundation';
      button.dataset.suit = suit;
      pile.append(button);
    } else {
      const slot = emptySlot(MARK[suit], isRed(suit) ? 'red' : 'black', `空的${NAME[suit]}堆，從 A 開始`);
      slot.dataset.action = 'foundation';
      slot.dataset.suit = suit;
      pile.append(slot);
    }
    top.append(pile);
  }

  const columns = document.createElement('div');
  columns.className = 'columns';
  state.tableau.forEach((pileCards, col) => {
    const pile = document.createElement('div');
    pile.className = 'pile';
    pile.dataset.drop = 'column';
    pile.dataset.col = String(col);
    if (!pileCards.length) {
      const slot = emptySlot('K', '', `空列，只可放 K`);
      slot.dataset.action = 'column';
      slot.dataset.col = String(col);
      pile.append(slot);
    }
    pileCards.forEach((card, index) => {
      const selected = selection?.kind === 'tableau' && selection.col === col && index >= selection.index && card.up;
      const button = cardNode(card, selected ? 'is-selected' : '');
      if (selected) button.setAttribute('aria-pressed', 'true');
      if (landedKey && landedKey === keyOf(card)) button.classList.add('land');
      button.dataset.action = 'column';
      button.dataset.col = String(col);
      button.dataset.index = String(index);
      pile.append(button);
    });
    columns.append(pile);
  });
  board.append(top, columns);
  if (selection && mode === 'play') markLegal(selection);
}

function fitBoard() {
  board.style.transform = 'none';
  const available = felt.clientHeight;
  const needed = board.scrollHeight;
  const scale = needed > 0 ? Math.min(1, (available - 2) / needed) : 1;
  board.dataset.scale = String(scale);
  board.style.transform = scale < 0.995 ? `scale(${scale})` : 'none';
}

function resizeFx() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(1, felt.clientWidth);
  const height = Math.max(1, felt.clientHeight);
  fxCanvas.width = Math.floor(width * dpr);
  fxCanvas.height = Math.floor(height * dpr);
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function capture() {
  return {
    cards: [...board.querySelectorAll('[data-key]')].map((el) => ({
      key: el.dataset.key,
      rect: el.getBoundingClientRect(),
      node: el,
    })),
    stock: board.querySelector('[data-action="stock"]')?.getBoundingClientRect() || null,
    waste: board.querySelector('[data-action="waste"]')?.getBoundingClientRect() || null,
  };
}

function flyGhost(node, from, to) {
  if (!from || !to || reduce) return;
  const ghost = node.cloneNode(true);
  ghost.style.position = 'fixed';
  ghost.style.left = `${from.left}px`;
  ghost.style.top = `${from.top}px`;
  ghost.style.width = `${from.width}px`;
  ghost.style.height = `${from.height}px`;
  ghost.style.margin = '0';
  ghost.style.zIndex = '30';
  ghost.style.pointerEvents = 'none';
  document.body.append(ghost);
  const anim = ghost.animate([
    { transform: 'translate(0, 0)', opacity: 1 },
    { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(0.92)`, opacity: 0.15 },
  ], { duration: 260, easing: 'ease-in' });
  anim.onfinish = () => ghost.remove();
}

function animateFrom(shot, prev, fromStock) {
  if (reduce) return;
  const scale = Number(board.dataset.scale || 1) || 1;
  const prevWaste = prev?.waste?.at(-1);
  board.querySelectorAll('[data-key]').forEach((el) => {
    const key = el.dataset.key;
    const old = shot.cards.find((card) => card.key === key);
    const wasInStock = prev?.stock?.some((card) => keyOf(card) === key);
    const wasBuriedWaste = prev?.waste?.some((card) => keyOf(card) === key) && (!prevWaste || keyOf(prevWaste) !== key);
    let first = old?.rect || null;
    if (!first && (fromStock || wasInStock)) first = shot.stock;
    if (!first && wasBuriedWaste) first = shot.waste;
    const last = el.getBoundingClientRect();
    const wasUp = prev ? [...prev.tableau.flat(), ...prev.waste, ...SUITS.flatMap((suit) => prev.foundations[suit])]
      .some((card) => keyOf(card) === key && card.up) : false;
    const inPrev = prev ? [...prev.tableau.flat(), ...prev.stock, ...prev.waste, ...SUITS.flatMap((suit) => prev.foundations[suit])]
      .some((card) => keyOf(card) === key) : false;
    const flip = el.classList.contains('up') && ((fromStock && el.dataset.up === '1' && !old) || (inPrev && !wasUp));
    if (!first && !flip) {
      if (wasBuriedWaste) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      return;
    }
    const dx = first ? (first.left - last.left) / scale : 0;
    const dy = first ? (first.top - last.top) / scale : 0;
    const delay = fromStock ? Number(el.dataset.deal || 0) : 0;
    if (Math.hypot(dx, dy) < 0.8 && !flip) return;
    el.style.zIndex = '20';
    const frames = flip
      ? [
        { transform: `translate(${dx}px, ${dy}px) rotateY(86deg)` },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.35}px) rotateY(0deg)`, offset: 0.55 },
        { transform: 'none' },
      ]
      : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }];
    const anim = el.animate(frames, {
      duration: fromStock ? 460 : 300,
      delay,
      easing: 'cubic-bezier(.18,.84,.22,1)',
      fill: 'backwards',
    });
    anim.onfinish = () => { el.style.zIndex = ''; };
  });
  if (!state) return;
  for (const old of shot.cards) {
    if (board.querySelector(`[data-key="${old.key}"]`)) continue;
    if (state.stock.some((card) => keyOf(card) === old.key)) {
      const stockNow = board.querySelector('[data-action="stock"]')?.getBoundingClientRect();
      flyGhost(old.node, old.rect, stockNow);
    }
  }
}

function dealDelays() {
  const delays = new Map();
  let order = 0;
  for (let row = 0; row < 7; row += 1) {
    for (let col = row; col < 7; col += 1) {
      delays.set(keyOf(state.tableau[col][row]), order * 36);
      order += 1;
    }
  }
  return delays;
}

function render({ prev = null, animate = false, fromStock = false } = {}) {
  const shot = animate ? capture() : null;
  const delays = fromStock && state ? dealDelays() : null;
  if (!state) paintIntro();
  else paintBoard();
  if (delays) {
    board.querySelectorAll('[data-key]').forEach((el) => {
      if (delays.has(el.dataset.key)) el.dataset.deal = String(delays.get(el.dataset.key));
    });
  }
  fitBoard();
  resizeFx();
  if (animate && shot) animateFrom(shot, prev, fromStock);
  syncChrome();
}

function markLegal(spec) {
  board.querySelectorAll('[data-drop]').forEach((drop) => {
    if (drop.dataset.drop === 'stock' || drop.dataset.drop === 'waste') return;
    if (preview(spec, drop) !== state) drop.classList.add('is-legal');
  });
}

function preview(spec, drop) {
  if (!state || !spec || !drop) return state;
  if (drop.dataset.drop === 'foundation') {
    if (spec.kind === 'waste') return moveWasteToFoundation(state);
    if (spec.kind === 'tableau' && spec.index === state.tableau[spec.col].length - 1) {
      return moveTableauToFoundation(state, spec.col);
    }
    return state;
  }
  if (drop.dataset.drop === 'column') {
    const col = Number(drop.dataset.col);
    if (spec.kind === 'waste') return moveWasteToTableau(state, col);
    if (spec.kind === 'tableau') return moveTableau(state, spec.col, spec.index, col);
  }
  return state;
}

function cardFrom(spec) {
  if (!spec || !state) return null;
  if (spec.kind === 'waste') return state.waste.at(-1) || null;
  return state.tableau[spec.col]?.[spec.index] || null;
}

function specFrom(target) {
  if (!target) return null;
  if (target.dataset.action === 'waste' && target.dataset.key) return { kind: 'waste' };
  if (target.dataset.action === 'column' && target.dataset.up === '1') {
    return { kind: 'tableau', col: Number(target.dataset.col), index: Number(target.dataset.index) };
  }
  return null;
}

function isRecycle(prev, next) {
  return !prev.stock.length && prev.waste.length > 0 && !next.waste.length && next.stock.length > 0;
}

function reveals(prev, next) {
  const before = new Map();
  for (const card of prev.tableau.flat()) before.set(keyOf(card), card.up);
  let count = 0;
  for (const card of next.tableau.flat()) {
    if (card.up && before.get(keyOf(card)) === false) count += 1;
  }
  return count;
}

function foundationCard(prev, next) {
  for (const suit of SUITS) {
    if (next.foundations[suit].length > prev.foundations[suit].length) return next.foundations[suit].at(-1);
  }
  return null;
}

function scoreDelta(prev, next) {
  let delta = reveals(prev, next) * 5;
  for (const suit of SUITS) {
    const gain = next.foundations[suit].length - prev.foundations[suit].length;
    if (gain > 0) delta += gain * 10;
  }
  if (prev.waste.length > next.waste.length && !isRecycle(prev, next)) {
    const toFoundation = SUITS.some((suit) => next.foundations[suit].length > prev.foundations[suit].length);
    if (!toFoundation) delta += 5;
  }
  if (isRecycle(prev, next) && recycles >= 1) delta -= 20;
  return delta;
}

function floater(anchor, text, negative) {
  if (!anchor || reduce) return;
  const feltRect = felt.getBoundingClientRect();
  const rect = anchor.getBoundingClientRect();
  const node = document.createElement('span');
  node.className = `floater${negative ? ' down' : ''}`;
  node.textContent = text;
  const x = rect.left + rect.width / 2 - feltRect.left;
  const y = rect.top - feltRect.top;
  node.style.left = `${Math.max(18, Math.min(feltRect.width - 18, x))}px`;
  node.style.top = `${Math.max(10, y)}px`;
  felt.append(node);
  node.addEventListener('animationend', () => node.remove());
}

function burstAt(rect, color, count = 18) {
  if (!rect) return;
  const feltRect = felt.getBoundingClientRect();
  const x = rect.left + rect.width / 2 - feltRect.left;
  const y = rect.top + rect.height / 2 - feltRect.top;
  const total = reduce ? 6 : count;
  for (let i = 0; i < total; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 150;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      life: 680,
      max: 680,
      color,
      size: 2 + Math.random() * 3.2,
      g: 260,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 8,
    });
  }
}

function shower() {
  const width = felt.clientWidth;
  const total = reduce ? 10 : 64;
  for (let i = 0; i < total; i += 1) {
    sparks.push({
      x: Math.random() * width,
      y: -12 - Math.random() * 80,
      vx: -30 + Math.random() * 60,
      vy: 50 + Math.random() * 110,
      life: 1500,
      max: 1500,
      color: Math.random() > 0.45 ? '#f0d090' : '#fff8ea',
      size: 2 + Math.random() * 3,
      g: 30,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 6,
    });
  }
}

function shakeEl(el) {
  if (!el || reduce) return;
  el.animate([
    { transform: 'translateX(0)' },
    { transform: 'translateX(-5px)' },
    { transform: 'translateX(5px)' },
    { transform: 'translateX(-3px)' },
    { transform: 'translateX(0)' },
  ], { duration: 280 });
}

function findHint(snapshot) {
  for (let col = 0; col < 7; col += 1) {
    const card = snapshot.tableau[col].at(-1);
    if (card && moveTableauToFoundation(snapshot, col) !== snapshot) {
      return { key: keyOf(card), drop: `[data-drop="foundation"][data-suit="${card.suit}"]`, text: `收到${NAME[card.suit]}` };
    }
  }
  const waste = snapshot.waste.at(-1);
  if (waste && moveWasteToFoundation(snapshot) !== snapshot) {
    return { key: keyOf(waste), drop: `[data-drop="foundation"][data-suit="${waste.suit}"]`, text: `收到${NAME[waste.suit]}` };
  }
  for (let from = 0; from < 7; from += 1) {
    const pile = snapshot.tableau[from];
    for (let index = 0; index < pile.length; index += 1) {
      for (let col = 0; col < 7; col += 1) {
        if (col === from) continue;
        const next = moveTableau(snapshot, from, index, col);
        if (next !== snapshot && ups(next) > ups(snapshot)) {
          return { key: keyOf(pile[index]), drop: `[data-drop="column"][data-col="${col}"]`, text: '翻開下面的牌' };
        }
      }
    }
  }
  if (waste) {
    for (let col = 0; col < 7; col += 1) {
      if (moveWasteToTableau(snapshot, col) !== snapshot) {
        return { key: keyOf(waste), drop: `[data-drop="column"][data-col="${col}"]`, text: '接到這一列' };
      }
    }
  }
  for (let from = 0; from < 7; from += 1) {
    const pile = snapshot.tableau[from];
    for (let index = 1; index < pile.length; index += 1) {
      if (pile[index].rank !== 13) continue;
      for (let col = 0; col < 7; col += 1) {
        if (snapshot.tableau[col].length) continue;
        if (moveTableau(snapshot, from, index, col) !== snapshot) {
          return { key: keyOf(pile[index]), drop: `[data-drop="column"][data-col="${col}"]`, text: '把 K 移到空位' };
        }
      }
    }
  }
  if (snapshot.stock.length || snapshot.waste.length) {
    return { key: null, drop: '[data-action="stock"]', text: snapshot.stock.length ? '翻一張' : '重洗牌堆' };
  }
  for (let from = 0; from < 7; from += 1) {
    const pile = snapshot.tableau[from];
    for (let index = 0; index < pile.length; index += 1) {
      for (let col = 0; col < 7; col += 1) {
        if (col === from) continue;
        if (moveTableau(snapshot, from, index, col) !== snapshot) {
          return { key: keyOf(pile[index]), drop: `[data-drop="column"][data-col="${col}"]`, text: '換一列接上' };
        }
      }
    }
  }
  return null;
}

function nextFoundationMove(snapshot) {
  let best = null;
  for (let col = 0; col < 7; col += 1) {
    const card = snapshot.tableau[col].at(-1);
    if (!card || moveTableauToFoundation(snapshot, col) === snapshot) continue;
    if (!best || card.rank < best.rank) best = { type: 'tableau', col, rank: card.rank };
  }
  const waste = snapshot.waste.at(-1);
  if (waste && moveWasteToFoundation(snapshot) !== snapshot && (!best || waste.rank < best.rank)) {
    best = { type: 'waste', rank: waste.rank };
  }
  return best;
}

function canAuto(snapshot) {
  if (!snapshot || snapshot.won || snapshot.stock.length || snapshot.waste.length) return false;
  if (!snapshot.tableau.every((pile) => pile.every((card) => card.up))) return false;
  return Boolean(nextFoundationMove(snapshot));
}

function isStuck(snapshot) {
  if (!snapshot || snapshot.won || snapshot.stock.length || snapshot.waste.length) return false;
  return !findHint(snapshot);
}

function countUp(el, to) {
  if (reduce) {
    el.textContent = String(to);
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / 700);
    el.textContent = String(Math.round(to * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function showVeil(kind) {
  veil.hidden = false;
  veil.classList.toggle('won', kind === 'won');
  veil.classList.toggle('stuck', kind === 'stuck');
  seal.hidden = kind !== 'won';
  if (kind === 'won') {
    kicker.textContent = '收齊';
    veilTitle.textContent = '接龍';
    const bonus = Math.max(0, 360 - elapsed);
    veilCopy.textContent = bonus
      ? `${moves} 步 · ${formatTime(elapsed)} · 時間獎勵 +${bonus}`
      : `${moves} 步 · ${formatTime(elapsed)}`;
    resultScore.hidden = false;
    countUp(resultScore.querySelector('strong'), score);
    dealBtn.textContent = '再來一局';
    veilHint.textContent = 'U 可以撤回這一收';
  } else if (kind === 'stuck') {
    kicker.textContent = '此局';
    veilTitle.textContent = '走不通';
    veilCopy.textContent = '牌堆空了，沒有可以再接的牌。';
    resultScore.hidden = true;
    dealBtn.textContent = '再來一局';
    veilHint.textContent = '換一副牌再鋪';
  } else {
    kicker.textContent = '開局';
    veilTitle.textContent = '接龍';
    veilCopy.textContent = '紅黑相間，由 K 接到 A。花色堆從 A 收到 K，四門收滿就過關。';
    resultScore.hidden = true;
    dealBtn.textContent = '發牌';
    veilHint.textContent = '拖動接牌，雙擊收到花色堆';
  }
  bestLine.textContent = `最佳 ${best}`;
  const sheet = veil.querySelector('.sheet');
  sheet.classList.remove('in');
  void sheet.offsetWidth;
  sheet.classList.add('in');
}

function onWin() {
  if (celebrated) return;
  celebrated = true;
  mode = 'won';
  window.clearTimeout(autoTimer);
  window.clearInterval(clock);
  const bonus = Math.max(0, 360 - elapsed);
  score += bonus;
  if (score > best) {
    best = score;
    try { localStorage.setItem('jielong-best', String(best)); } catch { /* ignore */ }
  }
  syncChrome();
  showVeil('won');
  play('win');
  shower();
  for (const suit of SUITS) {
    const el = board.querySelector(`[data-drop="foundation"][data-suit="${suit}"] .card`);
    burstAt(el?.getBoundingClientRect(), isRed(suit) ? '#e15a52' : '#f6e7c4', 16);
  }
  status('四門收齊。', `過關。分數 ${score}，${moves} 步，用時 ${formatTime(elapsed)}。`);
}

function onStuck() {
  mode = 'stuck';
  window.clearInterval(clock);
  showVeil('stuck');
  syncChrome();
  status('這局走不通。', '這局走不通。牌堆空了，沒有可以再接的牌。');
  play('invalid');
}

function apply(next, { record = true } = {}) {
  if (!state || !next || next === state) return false;
  const prev = state;
  if (record) {
    holdAuto = false;
    history.push({ state, score, moves, recycles });
    if (history.length > 300) history.shift();
  }
  const founded = foundationCard(prev, next);
  const opened = reveals(prev, next);
  const recycling = isRecycle(prev, next);
  const delta = scoreDelta(prev, next);
  if (recycling) recycles += 1;
  score += delta;
  moves += 1;
  state = next;
  selection = null;
  landedKey = founded ? keyOf(founded) : '';
  render({ prev, animate: !reduce });
  landedKey = '';
  if (delta) {
    bump(scoreStat);
    const anchor = founded
      ? board.querySelector(`[data-key="${keyOf(founded)}"]`)
      : board.querySelector('[data-action="waste"], [data-action="stock"]');
    floater(anchor, `${delta > 0 ? '+' : ''}${delta}`, delta < 0);
  }
  if (founded) {
    banner(`收到${NAME[founded.suit]}`, true);
    play('foundation', founded.rank);
    burstAt(board.querySelector(`[data-key="${keyOf(founded)}"]`)?.getBoundingClientRect(), isRed(founded.suit) ? '#e15a52' : '#f3e6c8', 14);
  } else if (opened) {
    banner('翻開');
    play('flip');
  } else if (recycling) {
    banner(delta < 0 ? '重洗 −20' : '重洗');
    play('recycle');
  } else {
    play('place');
  }
  syncChrome();
  if (state.won) {
    onWin();
    return true;
  }
  if (mode !== 'auto' && !holdAuto && canAuto(state)) scheduleAuto();
  else if (mode !== 'auto' && isStuck(state)) onStuck();
  else if (mode === 'play') status(founded ? `收到${NAME[founded.suit]}` : '拖動接牌，雙擊收到花色堆');
  return true;
}

function scheduleAuto() {
  window.clearTimeout(autoTimer);
  autoTimer = window.setTimeout(runAutoStep, reduce ? 0 : 360);
}

function runAutoStep() {
  if (!state || state.won || mode === 'won') return;
  if (!canAuto(state)) {
    if (mode === 'auto') mode = 'play';
    syncChrome();
    return;
  }
  if (mode !== 'auto') {
    mode = 'auto';
    history.push({ state, score, moves, recycles });
    banner('自動收牌', true);
    play('hint');
    syncChrome();
  }
  const move = nextFoundationMove(state);
  if (!move) {
    mode = 'play';
    syncChrome();
    return;
  }
  const next = move.type === 'waste' ? moveWasteToFoundation(state) : moveTableauToFoundation(state, move.col);
  apply(next, { record: false });
  if (state.won || mode === 'won') return;
  autoTimer = window.setTimeout(runAutoStep, reduce ? 0 : 170);
}

function doDraw() {
  if (mode !== 'play' || !state) return;
  const next = draw(state);
  if (next === state) {
    shakeEl(board.querySelector('[data-action="stock"]'));
    play('invalid');
    return;
  }
  apply(next);
}

let lastHome = { key: '', time: 0 };

function trySendHome(spec) {
  const card = cardFrom(spec);
  if (!card) return;
  const stamp = keyOf(card);
  if (stamp === lastHome.key && performance.now() - lastHome.time < 320) return;
  const next = spec.kind === 'waste'
    ? moveWasteToFoundation(state)
    : (spec.index === state.tableau[spec.col].length - 1 ? moveTableauToFoundation(state, spec.col) : state);
  if (next === state) {
    shakeEl(board.querySelector(`[data-key="${keyOf(card)}"]`));
    banner('還不能收');
    play('invalid');
    return;
  }
  lastHome = { key: stamp, time: performance.now() };
  apply(next);
}

function selectSpec(spec, target) {
  if (!spec) {
    if (selection) {
      shakeEl(target);
      banner('不能接');
      play('invalid');
    } else if (target?.classList.contains('down')) {
      shakeEl(target);
    }
    return;
  }
  if (spec.kind === 'tableau' && !sequenceOk(state.tableau[spec.col], spec.index)) {
    selection = null;
    render();
    shakeEl(target);
    play('invalid');
    return;
  }
  const same = selection
    && selection.kind === spec.kind
    && selection.col === spec.col
    && selection.index === spec.index;
  selection = same ? null : spec;
  render();
  if (selection) play('slide');
}

function deal() {
  const token = ++dealToken;
  window.clearTimeout(autoTimer);
  window.clearInterval(clock);
  history = [];
  selection = null;
  score = 0;
  moves = 0;
  recycles = 0;
  elapsed = 0;
  celebrated = false;
  holdAuto = false;
  mode = 'deal';
  veil.hidden = true;
  bannerEl.hidden = true;
  state = createGame();
  unlock();
  play('deal');
  render({ fromStock: !reduce, animate: !reduce, prev: null });
  status('發牌。', '發牌。紅黑相間，由 K 接到 A。');
  const wait = reduce ? 40 : 27 * 36 + 520;
  window.setTimeout(() => {
    if (token !== dealToken || mode !== 'deal') return;
    mode = 'play';
    startClock();
    syncChrome();
    status('拖動接牌，雙擊收到花色堆');
    if (canAuto(state)) scheduleAuto();
  }, wait);
}

function undo() {
  if (!history.length || mode === 'deal' || mode === 'intro') return;
  window.clearTimeout(autoTimer);
  const snap = history.pop();
  const prev = state;
  state = snap.state;
  score = snap.score;
  moves = snap.moves;
  recycles = snap.recycles;
  selection = null;
  celebrated = false;
  holdAuto = true;
  mode = 'play';
  veil.hidden = true;
  render({ prev, animate: !reduce });
  startClock();
  play('undo');
  status('已撤銷');
  syncChrome();
}

function hint() {
  if (mode !== 'play' || !state) return;
  unlock();
  const found = findHint(state);
  if (!found) {
    banner('沒有可走的牌');
    play('invalid');
    if (isStuck(state)) onStuck();
    return;
  }
  board.querySelectorAll('.is-hint').forEach((el) => el.classList.remove('is-hint'));
  if (found.key) board.querySelector(`[data-key="${found.key}"]`)?.classList.add('is-hint');
  board.querySelector(found.drop)?.classList.add('is-hint');
  banner(found.text, true);
  play('hint');
  status(found.text);
}

function toggleMute() {
  unlock();
  setMuted(!isMuted());
  renderMute();
}

board.addEventListener('pointerdown', (event) => {
  if (mode !== 'play' || event.button > 0) return;
  const target = event.target.closest('[data-action]');
  const spec = specFrom(target);
  if (!spec) return;
  if (spec.kind === 'tableau' && !sequenceOk(state.tableau[spec.col], spec.index)) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, spec, target, dragging: false, layer: null };
  target.setPointerCapture?.(event.pointerId);
});

function cardsIn(spec) {
  if (spec.kind === 'waste') return [state.waste.at(-1)];
  return state.tableau[spec.col].slice(spec.index);
}

function startDrag(info, event) {
  const cards = cardsIn(info.spec).filter(Boolean);
  const sources = cards.map((card) => board.querySelector(`[data-key="${keyOf(card)}"]`)).filter(Boolean);
  if (!sources.length) return;
  const first = sources[0].getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'drag';
  layer.style.width = `${first.width}px`;
  const overlap = Math.max(12, first.height - first.width * 0.46);
  sources.forEach((el, index) => {
    el.classList.add('is-dim');
    const clone = el.cloneNode(true);
    clone.classList.remove('is-dim', 'is-selected');
    clone.style.width = `${first.width}px`;
    clone.style.height = `${first.height}px`;
    clone.style.margin = index === 0 ? '0' : `-${overlap}px 0 0`;
    layer.append(clone);
  });
  document.body.append(layer);
  info.layer = layer;
  info.offsetX = event.clientX - first.left;
  info.offsetY = event.clientY - first.top;
  info.dragging = true;
  moveDrag(event);
  play('slide');
}

function dropAt(x, y, layer) {
  if (layer) layer.style.visibility = 'hidden';
  const el = document.elementFromPoint(x, y);
  if (layer) layer.style.visibility = '';
  return el?.closest('[data-drop]') || null;
}

function moveDrag(event) {
  const info = pointer;
  if (!info?.layer) return;
  info.layer.style.left = `${event.clientX - info.offsetX}px`;
  info.layer.style.top = `${event.clientY - info.offsetY}px`;
  board.querySelectorAll('.is-hot').forEach((el) => el.classList.remove('is-hot'));
  const drop = dropAt(event.clientX, event.clientY, info.layer);
  if (drop && preview(info.spec, drop) !== state) {
    const card = cardFrom(info.spec);
    const hot = drop.dataset.drop === 'foundation' && card
      ? board.querySelector(`[data-drop="foundation"][data-suit="${card.suit}"]`)
      : drop;
    hot?.classList.add('is-hot');
  }
}

function finishDrag(event) {
  const info = pointer;
  board.querySelectorAll('.is-hot').forEach((el) => el.classList.remove('is-hot'));
  const drop = info.layer ? dropAt(event.clientX, event.clientY, info.layer) : null;
  const next = drop ? preview(info.spec, drop) : state;
  justDragged = true;
  if (next !== state) {
    info.layer?.remove();
    board.querySelectorAll('.is-dim').forEach((el) => el.classList.remove('is-dim'));
    apply(next);
    return;
  }
  const back = info.target.getBoundingClientRect();
  const current = info.layer?.getBoundingClientRect();
  if (info.layer && current && !reduce) {
    const anim = info.layer.animate([
      { transform: 'none' },
      { transform: `translate(${back.left - current.left}px, ${back.top - current.top}px)` },
    ], { duration: 180, easing: 'ease-in' });
    anim.onfinish = () => info.layer.remove();
  } else {
    info.layer?.remove();
  }
  board.querySelectorAll('.is-dim').forEach((el) => el.classList.remove('is-dim'));
  if (drop && drop.dataset.drop !== 'stock' && drop.dataset.drop !== 'waste') {
    banner('不能接');
    play('invalid');
    shakeEl(info.target);
  }
}

board.addEventListener('pointermove', (event) => {
  if (!pointer || event.pointerId !== pointer.id) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  if (!pointer.dragging && Math.hypot(dx, dy) > 8) startDrag(pointer, event);
  if (pointer.dragging) moveDrag(event);
});

function endPointer(event) {
  if (!pointer || event.pointerId !== pointer.id) return;
  const dragged = pointer.dragging;
  if (dragged) finishDrag(event);
  pointer = null;
  if (dragged) window.setTimeout(() => { justDragged = false; }, 0);
}

board.addEventListener('pointerup', endPointer);
board.addEventListener('pointercancel', (event) => {
  if (!pointer || event.pointerId !== pointer.id) return;
  pointer.layer?.remove();
  board.querySelectorAll('.is-dim').forEach((el) => el.classList.remove('is-dim'));
  const dragged = pointer.dragging;
  justDragged = dragged;
  pointer = null;
  if (dragged) window.setTimeout(() => { justDragged = false; }, 0);
});

board.addEventListener('click', (event) => {
  if (justDragged) {
    justDragged = false;
    return;
  }
  const target = event.target.closest('[data-action]');
  if (!target) return;
  if (mode === 'intro' || mode === 'won' || mode === 'stuck') {
    if (target.dataset.action === 'stock') deal();
    return;
  }
  if (mode !== 'play') return;
  unlock();
  if (target.dataset.action === 'stock') {
    doDraw();
    return;
  }
  const spec = specFrom(target);
  const card = cardFrom(spec);
  const now = performance.now();
  if (spec && card && lastTap.key === keyOf(card) && now - lastTap.time < 340) {
    lastTap = { key: '', time: 0 };
    trySendHome(spec);
    return;
  }
  if (spec && card) lastTap = { key: keyOf(card), time: now };
  const drop = event.target.closest('[data-drop]');
  if (selection && drop && drop.dataset.drop !== 'waste' && drop.dataset.drop !== 'stock') {
    const next = preview(selection, drop);
    if (next !== state) {
      apply(next);
      return;
    }
    if (!spec) {
      shakeEl(target);
      banner('不能接');
      play('invalid');
      return;
    }
  }
  selectSpec(spec, target);
});

board.addEventListener('dblclick', (event) => {
  if (mode !== 'play') return;
  const spec = specFrom(event.target.closest('[data-action]'));
  if (spec) trySendHome(spec);
});

board.addEventListener('contextmenu', (event) => event.preventDefault());

dealBtn.addEventListener('click', () => deal());
resetBtn.addEventListener('click', () => deal());
undoBtn.addEventListener('click', () => undo());
hintBtn.addEventListener('click', () => hint());
muteBtn.addEventListener('click', () => toggleMute());

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (event.key === ' ') {
    if (event.target.closest('.actions, .ghost, .cta')) return;
    event.preventDefault();
    unlock();
    if (mode === 'play') doDraw();
    else if (mode === 'intro' || mode === 'won' || mode === 'stuck') deal();
    return;
  }
  if (key === 'enter') {
    if (event.target.closest('button, a')) return;
    if (mode === 'intro' || mode === 'won' || mode === 'stuck') deal();
    return;
  }
  if (key === 'u') undo();
  else if (key === 'h') hint();
  else if (key === 'm') toggleMute();
  else if (key === 'r') deal();
  else if (key === 'escape' && selection) {
    selection = null;
    render();
  }
});

window.addEventListener('resize', () => {
  fitBoard();
  resizeFx();
});

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const dt = Math.min(0.05, fxLast ? (now - fxLast) / 1000 : 0.016);
  fxLast = now;
  const width = felt.clientWidth;
  const height = felt.clientHeight;
  if (!width || !height) return;
  fxCtx.clearRect(0, 0, width, height);
  for (const mote of motes) {
    mote.y -= mote.vy * dt;
    mote.x += mote.vx * dt;
    if (mote.y < 0) mote.y = 1;
    if (mote.x < 0) mote.x = 1;
    if (mote.x > 1) mote.x = 0;
    fxCtx.globalAlpha = mote.a;
    fxCtx.fillStyle = '#f6e7c4';
    fxCtx.beginPath();
    fxCtx.arc(mote.x * width, mote.y * height, mote.r, 0, Math.PI * 2);
    fxCtx.fill();
  }
  for (let i = sparks.length - 1; i >= 0; i -= 1) {
    const spark = sparks[i];
    spark.life -= dt * 1000;
    if (spark.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    spark.vy += (spark.g || 0) * dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.rot += spark.vr * dt;
    fxCtx.save();
    fxCtx.globalAlpha = Math.max(0, spark.life / spark.max);
    fxCtx.translate(spark.x, spark.y);
    fxCtx.rotate(spark.rot);
    fxCtx.fillStyle = spark.color;
    fxCtx.fillRect(-spark.size / 2, -spark.size / 2, spark.size, spark.size * 0.72);
    fxCtx.restore();
  }
  fxCtx.globalAlpha = 1;
}

renderMute();
showVeil('intro');
render();
syncChrome();
status('點發牌，鋪開這一局。', '開局。紅黑相間，由 K 接到 A，花色堆從 A 收到 K。');
requestAnimationFrame(frame);
