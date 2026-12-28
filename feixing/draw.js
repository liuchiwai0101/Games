import {
  COLORS, FINISH, HANGARS, HOME, START, TRACK, cellColor, coordOf, flightOf,
} from './game.js';

export const VIEW = 720;
const PAD = 26;
const GRID = 15;

export function metrics() {
  const step = (VIEW - PAD * 2) / GRID;
  return { pad: PAD, step };
}

export function pointOf(r, c) {
  const { pad, step } = metrics();
  return { x: pad + (c + 0.5) * step, y: pad + (r + 0.5) * step, step };
}

export function hitPlane(game, x, y) {
  const { step } = metrics();
  let best = -1;
  let bestD = step * 0.55;
  const seen = [];
  game.active.forEach((side) => {
    game.planes[side].forEach((plane, index) => {
      if (plane.progress >= FINISH) return;
      const [r, c] = coordOf(side, plane.progress, index);
      seen.push({ side, index, r, c });
    });
  });
  seen.forEach((item) => {
    if (item.side !== game.turn) return;
    const p = pointOf(item.r, item.c);
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bestD) {
      bestD = d;
      best = item.index;
    }
  });
  return best;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPlane(ctx, x, y, color, scale, tilt, glow) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(28, 16, 8, 0.28)';
  ctx.beginPath();
  ctx.ellipse(1.2, 8, 12, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (glow) {
    ctx.shadowColor = '#fff1b8';
    ctx.shadowBlur = 14;
  }
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(3.4, -8, 3.2, -2);
    ctx.lineTo(14, 3.2);
    ctx.lineTo(14, 6.2);
    ctx.lineTo(3.1, 3.6);
    ctx.lineTo(2.4, 10.2);
    ctx.lineTo(6.4, 13.4);
    ctx.lineTo(6.4, 15.4);
    ctx.lineTo(0, 13.2);
    ctx.lineTo(-6.4, 15.4);
    ctx.lineTo(-6.4, 13.4);
    ctx.lineTo(-2.4, 10.2);
    ctx.lineTo(-3.1, 3.6);
    ctx.lineTo(-14, 6.2);
    ctx.lineTo(-14, 3.2);
    ctx.lineTo(-3.2, -2);
    ctx.quadraticCurveTo(-3.4, -8, 0, -14);
    ctx.closePath();
  };
  ctx.fillStyle = color.deep;
  ctx.save();
  ctx.translate(0.8, 1.1);
  body();
  ctx.fill();
  ctx.restore();
  ctx.shadowBlur = 0;
  const enamel = ctx.createLinearGradient(-8, -14, 10, 14);
  enamel.addColorStop(0, color.soft);
  enamel.addColorStop(0.45, color.hex);
  enamel.addColorStop(1, color.deep);
  ctx.fillStyle = enamel;
  body();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(-1.2, -6.2, 1.6, 3.4, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDie(ctx, x, y, value, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  roundRect(ctx, -26, -26, 52, 52, 11);
  const g = ctx.createLinearGradient(-26, -26, 26, 26);
  g.addColorStop(0, '#fffaf1');
  g.addColorStop(1, '#e4d0a0');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#8a6810';
  ctx.lineWidth = 2;
  ctx.stroke();
  const pips = {
    1: [[0, 0]],
    2: [[-11, -11], [11, 11]],
    3: [[-11, -11], [0, 0], [11, 11]],
    4: [[-11, -11], [11, -11], [-11, 11], [11, 11]],
    5: [[-11, -11], [11, -11], [0, 0], [-11, 11], [11, 11]],
    6: [[-11, -11], [11, -11], [-11, 0], [11, 0], [-11, 11], [11, 11]],
  };
  ctx.fillStyle = '#8d221c';
  (pips[value] || pips[1]).forEach(([px, py]) => {
    ctx.beginPath();
    ctx.arc(px, py, 3.8, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function tile(ctx, r, c, color, ring) {
  const { step } = metrics();
  const p = pointOf(r, c);
  const s = step * 0.86;
  roundRect(ctx, p.x - s / 2, p.y - s / 2, s, s, 6);
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 24, 10, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, step * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = '#fffaf1';
  ctx.fill();
  if (ring) {
    ctx.strokeStyle = '#fff4cc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, step * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawBoard(ctx, game, view) {
  const { pad, step } = metrics();
  ctx.clearRect(0, 0, VIEW, VIEW);

  const rim = ctx.createLinearGradient(0, 0, VIEW, VIEW);
  rim.addColorStop(0, '#2b3d58');
  rim.addColorStop(1, '#121b2b');
  ctx.fillStyle = rim;
  roundRect(ctx, 0, 0, VIEW, VIEW, 28);
  ctx.fill();

  const paper = ctx.createLinearGradient(0, 16, 0, VIEW - 16);
  paper.addColorStop(0, '#f7efdc');
  paper.addColorStop(1, '#ead9b4');
  ctx.fillStyle = paper;
  roundRect(ctx, 12, 12, VIEW - 24, VIEW - 24, 20);
  ctx.fill();
  ctx.strokeStyle = '#c4a15a';
  ctx.lineWidth = 3;
  ctx.stroke();

  HANGARS.forEach((hangar, side) => {
    if (!game.active.includes(side)) return;
    const color = COLORS[side];
    const x = pad + hangar.c * step + 5;
    const y = pad + hangar.r * step + 5;
    const size = step * 6 - 10;
    const wash = ctx.createLinearGradient(x, y, x + size, y + size);
    wash.addColorStop(0, color.soft);
    wash.addColorStop(1, color.hex);
    ctx.fillStyle = wash;
    roundRect(ctx, x, y, size, size, 16);
    ctx.fill();
    ctx.strokeStyle = color.deep;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(ctx, x + 8, y + 8, size - 16, size - 16, 12);
    ctx.fill();
    ctx.fillStyle = color.deep;
    ctx.font = '700 14px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${color.name}機場`, x + size / 2, y + 22);
    for (let i = 0; i < 4; i += 1) {
      const done = game.planes[side][i].progress >= FINISH;
      const [r, c] = coordOf(side, -1, i);
      const p = pointOf(r, c);
      ctx.beginPath();
      ctx.arc(p.x, p.y, step * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = done ? 'rgba(255,255,255,0.35)' : 'rgba(255,250,241,0.88)';
      ctx.fill();
      if (done) {
        ctx.fillStyle = color.deep;
        ctx.font = '700 12px "ZCOOL XiaoWei", serif';
        ctx.fillText('至', p.x, p.y + 4);
      }
    }
  });

  for (let i = 0; i < 52; i += 1) {
    const [r, c] = TRACK[i];
    tile(ctx, r, c, COLORS[cellColor(i)], START.includes(i));
  }

  game.active.forEach((side) => {
    HOME[side].forEach(([r, c]) => tile(ctx, r, c, COLORS[side], false));
    const flight = flightOf(side);
    const a = pointOf(flight.from[0], flight.from[1]);
    const b = pointOf(flight.to[0], flight.to[1]);
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = COLORS[side].deep;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(ang);
    ctx.fillStyle = COLORS[side].deep;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, 5);
    ctx.lineTo(-6, -5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  const mid = pointOf(7, 7);
  const wedges = [
    [Math.PI * 0.25, Math.PI * 0.75, COLORS[0]],
    [-Math.PI * 0.25, Math.PI * 0.25, COLORS[1]],
    [Math.PI * 0.75, Math.PI * 1.25, COLORS[3]],
    [Math.PI * 1.25, Math.PI * 1.75, COLORS[2]],
  ];
  wedges.forEach(([a0, a1, color]) => {
    ctx.beginPath();
    ctx.moveTo(mid.x, mid.y);
    ctx.arc(mid.x, mid.y, step * 0.92, a0, a1);
    ctx.closePath();
    ctx.fillStyle = color.hex;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(mid.x, mid.y, step * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = '#1b2433';
  ctx.fill();
  ctx.strokeStyle = '#e4c27a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f7efdc';
  ctx.font = '700 16px "ZCOOL XiaoWei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('終', mid.x, mid.y + 1);
  ctx.textBaseline = 'alphabetic';

  const legal = new Set(view.legal || []);
  game.active.forEach((side) => {
    game.planes[side].forEach((plane, index) => {
      if (plane.progress >= FINISH) return;
      const moving = view.mover && view.mover.side === side && view.mover.plane === index;
      if (moving) return;
      const [r, c] = coordOf(side, plane.progress, index);
      const p = pointOf(r, c);
      const glow = side === game.turn && legal.has(index);
      if (glow) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, step * 0.46, 0, Math.PI * 2);
        ctx.strokeStyle = '#fff4c8';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      const tilt = [-0.15, 1.35, 2.9, -1.7][side];
      drawPlane(ctx, p.x, p.y, COLORS[side], 0.78, tilt, glow);
    });
  });

  if (view.mover) {
    const p = pointOf(view.mover.coord[0], view.mover.coord[1]);
    drawPlane(ctx, p.x, p.y - (view.mover.lift || 0), COLORS[view.mover.side], 0.86, 0, true);
  }

  if (view.diceFace) drawDie(ctx, VIEW - 54, VIEW - 54, view.diceFace, view.diceSpin || 0);

  (view.bursts || []).forEach((burst) => {
    ctx.beginPath();
    ctx.arc(burst.x, burst.y, burst.r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 214, 140, ${burst.a})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const src = event.changedTouches ? event.changedTouches[0] : event;
  return {
    x: ((src.clientX - rect.left) / rect.width) * VIEW,
    y: ((src.clientY - rect.top) / rect.height) * VIEW,
  };
}
