export const COLORS = [
  { id: 'r', name: '紅', hex: '#d6453d', deep: '#8d221c', soft: '#f3b2aa' },
  { id: 'g', name: '綠', hex: '#2f9d62', deep: '#1b6840', soft: '#b7e4c8' },
  { id: 'b', name: '藍', hex: '#2f74c0', deep: '#1b4a82', soft: '#b7d4f2' },
  { id: 'y', name: '黃', hex: '#d4a017', deep: '#8a6810', soft: '#f3e0a0' },
];

// Layout units: pixel = unit * 10. Center sits at [36, 36].
export const TRACK = [
  [12.7, 28.0], [12.7, 32.0], [12.7, 40.0], [12.7, 44.0],
  [12.8, 48.2], [17.5, 43.2], [20.9, 43.2], [24.3, 43.2],
  [24.0, 48.8], [24.2, 51.1], [24.2, 54.5], [24.2, 57.2],
  [23.6, 60.2],
  [28.0, 59.3], [32.0, 59.3], [40.0, 59.3], [44.0, 59.3],
  [48.4, 60.2], [43.2, 54.5], [43.2, 51.1], [43.2, 47.7],
  [47.8, 48.8], [51.1, 48.8], [54.5, 48.8], [59.3, 48.2],
  [59.3, 44.0],
  [59.3, 40.0], [59.3, 32.0], [59.3, 28.0], [60.2, 23.8],
  [54.5, 28.8], [51.1, 28.8], [47.7, 28.8], [47.8, 23.2],
  [47.8, 20.9], [47.8, 17.5], [48.4, 11.8], [46.8, 12.7],
  [44.8, 12.7],
  [44.0, 12.7], [40.0, 12.7], [32.0, 12.7], [28.0, 12.7],
  [23.6, 11.8], [28.8, 17.5], [28.8, 20.9], [28.8, 24.3],
  [24.2, 23.2], [24.2, 20.9], [24.2, 17.5], [20.9, 28.8],
  [17.5, 28.8],
];

export const START = [3, 42, 29, 16];
export const FINISH = 57;
export const HOME_LEN = 6;
export const CENTER = [36, 36];

export const HANGARS = [
  { r: -2, c: 90 },
  { r: -2, c: -2 },
  { r: 90, c: -2 },
  { r: 90, c: 90 },
];

export const HOME = [
  [[16.8, 36], [19.6, 36], [22.4, 36], [25.2, 36], [28.0, 36], [30.6, 36]],
  [[36, 16.8], [36, 19.6], [36, 22.4], [36, 25.2], [36, 28.0], [36, 30.6]],
  [[55.2, 36], [52.4, 36], [49.6, 36], [46.8, 36], [44.0, 36], [41.4, 36]],
  [[36, 55.2], [36, 52.4], [36, 49.6], [36, 46.8], [36, 44.0], [36, 41.4]],
];

export function trackIndex(side, progress) {
  return (START[side] + progress) % 52;
}

export function cellColor(trackIdx) {
  return [3, 2, 1, 0][trackIdx % 4];
}

export function coordOf(side, progress, plane = 0) {
  if (progress < 0) {
    const hangar = HANGARS[side];
    return [hangar.r + Math.floor(plane / 2), hangar.c + (plane % 2)];
  }
  if (progress >= FINISH) return CENTER;
  if (progress >= 51) return HOME[side][progress - 51];
  return TRACK[trackIndex(side, progress)];
}

export function flightOf(side) {
  return {
    from: TRACK[trackIndex(side, 16)],
    to: TRACK[trackIndex(side, 28)],
    fromProgress: 16,
    toProgress: 28,
  };
}

function clonePlanes(planes) {
  return planes.map((side) => side.map((plane) => ({ ...plane })));
}

export function createGame(options = {}) {
  const seats = options.seats || 4;
  const active = seats === 2 ? [0, 2] : [0, 1, 2, 3];
  return {
    seats,
    active,
    planes: COLORS.map(() => Array.from({ length: 4 }, () => ({ progress: -1 }))),
    turn: 0,
    dice: 0,
    sixes: 0,
    rolled: false,
    winner: -1,
    lastMove: null,
    ply: 0,
    rng: options.rng || Math.random,
  };
}

export function finishedCount(game, side) {
  return game.planes[side].filter((plane) => plane.progress >= FINISH).length;
}

export function hangarCount(game, side) {
  return game.planes[side].filter((plane) => plane.progress < 0).length;
}

export function legalPlanes(game, side = game.turn) {
  if (game.winner >= 0 || !game.rolled) return [];
  const list = [];
  game.planes[side].forEach((plane, index) => {
    if (plane.progress < 0) {
      if (game.dice === 6) list.push(index);
    } else if (plane.progress < FINISH) list.push(index);
  });
  return list;
}

function bounceHome(progress, dice) {
  if (progress <= 50) {
    const dest = progress + dice;
    if (dest <= 50) return dest;
    const into = dest - 50;
    if (into <= HOME_LEN + 1) return 50 + into;
    return FINISH - (into - (HOME_LEN + 1));
  }
  const dest = progress + dice;
  if (dest <= FINISH) return dest;
  return FINISH - (dest - FINISH);
}

function applyJumpAndFlight(progress) {
  const events = [];
  let next = progress;
  if (next === 16) {
    next = 28;
    events.push({ type: 'fly', progress: next });
    if (next + 4 <= 50) {
      next += 4;
      events.push({ type: 'jump', progress: next });
    }
    return { progress: next, events };
  }
  if (next > 0 && next <= 50 && next % 4 === 0 && next + 4 <= 50) {
    next += 4;
    events.push({ type: 'jump', progress: next });
    if (next === 16) {
      next = 28;
      events.push({ type: 'fly', progress: next });
    }
  }
  return { progress: next, events };
}

function occupants(game, side, progress) {
  if (progress < 0 || progress >= 51) return [];
  const idx = trackIndex(side, progress);
  const found = [];
  game.active.forEach((other) => {
    if (other === side) return;
    game.planes[other].forEach((plane, planeIndex) => {
      if (plane.progress >= 0 && plane.progress < 51 && trackIndex(other, plane.progress) === idx) {
        found.push({ side: other, plane: planeIndex });
      }
    });
  });
  return found;
}

function homeCrossHits(game, mover, from, to) {
  const hits = [];
  const [r1, c1] = from;
  const [r2, c2] = to;
  game.active.forEach((side) => {
    if (side === mover) return;
    game.planes[side].forEach((plane, planeIndex) => {
      if (plane.progress < 51 || plane.progress >= FINISH) return;
      const [r, c] = HOME[side][plane.progress - 51];
      const minR = Math.min(r1, r2);
      const maxR = Math.max(r1, r2);
      const minC = Math.min(c1, c2);
      const maxC = Math.max(c1, c2);
      const dx = c2 - c1;
      const dy = r2 - r1;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((c - c1) * dx + (r - r1) * dy) / len2));
      const dist = Math.hypot(c - (c1 + t * dx), r - (r1 + t * dy));
      const onLine = dist <= 2.6
        && r >= minR - 0.2 && r <= maxR + 0.2
        && c >= minC - 0.2 && c <= maxC + 0.2
        && !(r === r1 && c === c1) && !(r === r2 && c === c2);
      if (onLine) hits.push({ side, plane: planeIndex });
    });
  });
  return hits;
}

function nextTurn(game) {
  const order = game.active;
  const at = order.indexOf(game.turn);
  return order[(at + 1) % order.length];
}

export function roll(game, forced) {
  if (game.winner >= 0 || game.rolled) return game;
  const dice = forced || 1 + Math.floor(game.rng() * 6);
  const sixes = dice === 6 ? game.sixes + 1 : 0;
  if (sixes >= 3) {
    const planes = clonePlanes(game.planes);
    const last = game.lastMove;
    if (last && last.type === 'move' && last.side === game.turn && planes[last.side][last.plane].progress < FINISH) {
      planes[last.side][last.plane] = { progress: -1 };
    }
    return {
      ...game,
      planes,
      dice: 6,
      sixes: 0,
      rolled: false,
      turn: nextTurn(game),
      lastMove: { type: 'triple', side: game.turn },
      ply: game.ply + 1,
    };
  }
  const next = { ...game, dice, sixes, rolled: true, lastMove: null };
  if (!legalPlanes(next).length) {
    const again = dice === 6;
    return {
      ...next,
      rolled: false,
      sixes: again ? sixes : 0,
      turn: again ? game.turn : nextTurn(game),
      lastMove: { type: 'pass', side: game.turn, dice },
    };
  }
  return next;
}

export function movePlane(game, planeIndex) {
  if (game.winner >= 0 || !game.rolled) return game;
  const side = game.turn;
  if (!legalPlanes(game).includes(planeIndex)) return game;
  const planes = clonePlanes(game.planes);
  const plane = planes[side][planeIndex];
  const events = [];
  let progress = plane.progress;
  const overshot = progress >= 0 && (
    (progress <= 50 && progress + game.dice > FINISH)
    || (progress > 50 && progress + game.dice > FINISH)
  );
  if (progress < 0) {
    progress = 0;
    events.push({ type: 'takeoff', progress });
  } else {
    progress = bounceHome(progress, game.dice);
    events.push({ type: overshot ? 'bounce' : 'step', progress });
    if (!overshot && progress <= 50) {
      const extra = applyJumpAndFlight(progress);
      progress = extra.progress;
      events.push(...extra.events);
    }
  }
  planes[side][planeIndex] = { progress };

  const captured = [];
  if (progress < 51) {
    occupants({ ...game, planes }, side, progress).forEach((hit) => {
      planes[hit.side][hit.plane] = { progress: -1 };
      captured.push(hit);
    });
  }
  if (events.some((event) => event.type === 'fly')) {
    const path = flightOf(side);
    homeCrossHits({ ...game, planes }, side, path.from, path.to).forEach((hit) => {
      if (planes[hit.side][hit.plane].progress >= 0) {
        planes[hit.side][hit.plane] = { progress: -1 };
        captured.push(hit);
      }
    });
  }

  const won = planes[side].every((item) => item.progress >= FINISH);
  const extra = game.dice === 6 && !won;
  return {
    ...game,
    planes,
    rolled: false,
    dice: game.dice,
    sixes: extra ? game.sixes : 0,
    turn: extra ? side : nextTurn(game),
    winner: won ? side : -1,
    lastMove: { type: 'move', side, plane: planeIndex, events, captured, progress },
    ply: game.ply + 1,
  };
}

export function choosePlane(game) {
  const options = legalPlanes(game);
  if (!options.length) return -1;
  const side = game.turn;
  let best = options[0];
  let bestScore = -Infinity;
  for (const index of options) {
    const preview = movePlane(game, index);
    const plane = preview.planes[side][index];
    let score = plane.progress;
    if (plane.progress >= FINISH) score += 80;
    if (game.planes[side][index].progress < 0) score += 36;
    score += (preview.lastMove?.captured.length || 0) * 50;
    if (preview.lastMove?.events.some((event) => event.type === 'fly')) score += 28;
    if (preview.lastMove?.events.some((event) => event.type === 'jump')) score += 10;
    game.active.forEach((other) => {
      if (other === side) return;
      game.planes[other].forEach((foe) => {
        if (foe.progress >= 0 && foe.progress < 51 && plane.progress >= 0 && plane.progress < 51) {
          const gap = (trackIndex(other, foe.progress) - trackIndex(side, plane.progress) + 52) % 52;
          if (gap > 0 && gap <= 6) score -= 8;
        }
      });
    });
    if (score > bestScore) {
      bestScore = score;
      best = index;
    }
  }
  return best;
}

export function demoPlay() {
  const game = createGame({ seats: 4 });
  game.planes[0][0].progress = 12;
  game.planes[0][1].progress = 28;
  game.planes[0][2].progress = 53;
  game.planes[1][0].progress = 8;
  game.planes[1][1].progress = 22;
  game.planes[2][0].progress = 18;
  game.planes[2][1].progress = 51;
  game.planes[3][0].progress = 6;
  game.planes[3][1].progress = 40;
  game.turn = 0;
  game.ply = 27;
  return game;
}

export function demoWin() {
  const game = demoPlay();
  game.planes[0] = Array.from({ length: 4 }, () => ({ progress: FINISH }));
  game.winner = 0;
  game.ply = 64;
  return game;
}
