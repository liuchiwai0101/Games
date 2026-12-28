import {
  COLORS, FINISH, HOME, START, TRACK, cellColor, coordOf,
} from './game.js';

export const VIEW = 720;
const PAD = 12;
const GRID = 19;
const CROSS = 15;
const CROSS_ORIGIN = 2;

export function metrics() {
  const step = (VIEW - PAD * 2) / GRID;
  return { pad: PAD, step };
}

function hangarPoint(r, c) {
  const { step } = metrics();
  const side = r < 0 && c > 14 ? 0 : r < 0 && c < 0 ? 1 : r > 14 && c < 0 ? 2 : 3;
  const plane = side === 0
    ? (r + 2) * 2 + (c - 15)
    : side === 1
      ? (r + 2) * 2 + (c + 2)
      : side === 2
        ? (r - 15) * 2 + (c + 2)
        : (r - 15) * 2 + (c - 15);
  const gap = step * 0.58;
  const inset = step * 0.78;
  const origin = [
    { x: VIEW - inset - gap, y: inset },
    { x: inset, y: inset },
    { x: inset, y: VIEW - inset - gap },
    { x: VIEW - inset - gap, y: VIEW - inset - gap },
  ][side];
  return {
    x: origin.x + (plane % 2) * gap,
    y: origin.y + Math.floor(plane / 2) * gap,
    step,
  };
}

export function pointOf(r, c) {
  if (r < 0 || c < 0 || r > 14 || c > 14) return hangarPoint(r, c);
  const { pad, step } = metrics();
  const origin = pad + CROSS_ORIGIN * step;
  return { x: origin + (c + 0.5) * step, y: origin + (r + 0.5) * step, step };
}

function crossOrigin() {
  const { pad, step } = metrics();
  return pad + CROSS_ORIGIN * step;
}

export function hitPlane(game, x, y) {
  const { step } = metrics();
  let best = -1;
  let bestD = step * 0.72;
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
  ctx.fillStyle = 'rgba(28, 16, 8, 0.22)';
  ctx.beginPath();
  ctx.ellipse(1.2, 8, 12, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (glow) {
    ctx.shadowColor = '#fff1b8';
    ctx.shadowBlur = 12;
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
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.beginPath();
  ctx.ellipse(-1.2, -6.2, 1.6, 3.4, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function cellRect(r, c) {
  const { step } = metrics();
  const p = pointOf(r, c);
  return { x: p.x - step / 2, y: p.y - step / 2, w: step, h: step, p, step };
}

function drawPackedCell(ctx, r, c, color) {
  const cell = cellRect(r, c);
  ctx.fillStyle = color.hex;
  ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
  ctx.strokeStyle = 'rgba(40, 28, 16, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, cell.w - 1, cell.h - 1);
  ctx.beginPath();
  ctx.arc(cell.p.x, cell.p.y, cell.step * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
}

function hangarBox(side) {
  const a = pointOf(...coordOf(side, -1, 0));
  const b = pointOf(...coordOf(side, -1, 3));
  const { step } = metrics();
  const pad = step * 0.28;
  const x = Math.min(a.x, b.x) - pad;
  const y = Math.min(a.y, b.y) - pad;
  return { x, y, size: Math.abs(b.x - a.x) + pad * 2 };
}

function drawHangar(ctx, game, side) {
  const color = COLORS[side];
  const box = hangarBox(side);
  const { step } = metrics();
  ctx.fillStyle = '#fff';
  roundRect(ctx, box.x, box.y, box.size, box.size, step * 0.16);
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    const [r, c] = coordOf(side, -1, i);
    const p = pointOf(r, c);
    ctx.beginPath();
    ctx.arc(p.x, p.y, step * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = color.hex;
    ctx.fill();
    if (game.planes[side][i].progress >= FINISH) {
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${Math.max(8, step * 0.24)}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('至', p.x, p.y + 0.5);
      ctx.textBaseline = 'alphabetic';
    }
  }
}

function drawTakeoff(ctx, side) {
  const color = COLORS[side];
  const start = TRACK[START[side]];
  const dest = pointOf(start[0], start[1]);
  const box = hangarBox(side);
  const from = {
    0: { x: box.x, y: box.y + box.size * 0.72 },
    1: { x: box.x + box.size, y: box.y + box.size * 0.72 },
    2: { x: box.x + box.size, y: box.y + box.size * 0.28 },
    3: { x: box.x, y: box.y + box.size * 0.28 },
  }[side];
  const ang = Math.atan2(dest.y - from.y, dest.x - from.x);
  const tipX = dest.x - Math.cos(ang) * 14;
  const tipY = dest.y - Math.sin(ang) * 14;
  ctx.save();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(tipX, tipY);
  ctx.rotate(ang);
  ctx.fillStyle = color.deep;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-3.5, 4);
  ctx.lineTo(-3.5, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHomeLane(ctx, side) {
  const color = COLORS[side];
  const lane = HOME[side];
  const first = cellRect(lane[0][0], lane[0][1]);
  const last = cellRect(lane[5][0], lane[5][1]);
  const x = Math.min(first.x, last.x);
  const y = Math.min(first.y, last.y);
  const w = Math.max(first.x + first.w, last.x + last.w) - x;
  const h = Math.max(first.y + first.h, last.y + last.h) - y;
  ctx.fillStyle = color.hex;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const inward = Math.atan2(last.p.y - first.p.y, last.p.x - first.p.x);
  lane.forEach(([r, c]) => {
    const p = pointOf(r, c);
    ctx.beginPath();
    ctx.arc(p.x, p.y, first.step * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(inward);
    ctx.fillStyle = color.deep;
    ctx.beginPath();
    ctx.moveTo(first.step * 0.1, 0);
    ctx.lineTo(-first.step * 0.05, first.step * 0.07);
    ctx.lineTo(-first.step * 0.05, -first.step * 0.07);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });
}

function octagonPath(ctx) {
  const { step } = metrics();
  const origin = crossOrigin();
  const outer = origin - step * 0.08;
  const inner = origin + CROSS * step + step * 0.08;
  const cut = step * 2.35;
  ctx.beginPath();
  ctx.moveTo(outer + cut, outer);
  ctx.lineTo(inner - cut, outer);
  ctx.lineTo(inner, outer + cut);
  ctx.lineTo(inner, inner - cut);
  ctx.lineTo(inner - cut, inner);
  ctx.lineTo(outer + cut, inner);
  ctx.lineTo(outer, inner - cut);
  ctx.lineTo(outer, outer + cut);
  ctx.closePath();
}

function drawOctagon(ctx) {
  octagonPath(ctx);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function drawTriangle(ctx, points, color) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  ctx.lineTo(points[1].x, points[1].y);
  ctx.lineTo(points[2].x, points[2].y);
  ctx.closePath();
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  const cx = (points[0].x + points[1].x + points[2].x) / 3;
  const cy = (points[0].y + points[1].y + points[2].y) / 3;
  return { x: cx, y: cy };
}

function drawCornerCut(ctx, corner) {
  const { step } = metrics();
  const o = crossOrigin();
  const span = CROSS * step;
  const cut = step * 2.35;
  const specs = {
    tl: { ax: o, ay: o + cut, bx: o + cut, by: o, ix: 1, iy: 1, colors: [COLORS[3], COLORS[2], COLORS[3], COLORS[2]], tilt: Math.PI * 0.75 },
    tr: { ax: o + span, ay: o + cut, bx: o + span - cut, by: o, ix: -1, iy: 1, colors: [COLORS[1], COLORS[0], COLORS[2], COLORS[1]], tilt: Math.PI * 0.25 },
    bl: { ax: o, ay: o + span - cut, bx: o + cut, by: o + span, ix: 1, iy: -1, colors: [COLORS[0], COLORS[2], COLORS[3], COLORS[0]], tilt: -Math.PI * 0.75 },
    br: { ax: o + span, ay: o + span - cut, bx: o + span - cut, by: o + span, ix: -1, iy: -1, colors: [COLORS[1], COLORS[2], COLORS[3], COLORS[1]], tilt: -Math.PI * 0.25 },
  }[corner];
  ctx.save();
  octagonPath(ctx);
  ctx.clip();
  const depth = step * 1.55;
  let plane = null;
  for (let i = 0; i < 4; i += 1) {
    const t0 = i / 4;
    const t1 = (i + 1) / 4;
    const p0 = { x: specs.ax + (specs.bx - specs.ax) * t0, y: specs.ay + (specs.by - specs.ay) * t0 };
    const p1 = { x: specs.ax + (specs.bx - specs.ax) * t1, y: specs.ay + (specs.by - specs.ay) * t1 };
    const midEdge = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const tip = { x: midEdge.x + specs.ix * depth, y: midEdge.y + specs.iy * depth };
    const mid = drawTriangle(ctx, [p0, p1, tip], specs.colors[i]);
    if (i === 1) plane = mid;
  }
  if (plane) {
    ctx.save();
    ctx.translate(plane.x, plane.y);
    ctx.rotate(specs.tilt);
    ctx.scale(Math.max(0.5, step / 68), Math.max(0.5, step / 68));
    ctx.fillStyle = '#fffdf6';
    ctx.strokeStyle = '#1c140c';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(2.2, -2);
    ctx.lineTo(9, 1.5);
    ctx.lineTo(9, 3.4);
    ctx.lineTo(2, 2.2);
    ctx.lineTo(1.4, 7);
    ctx.lineTo(4, 9);
    ctx.lineTo(-4, 9);
    ctx.lineTo(-1.4, 7);
    ctx.lineTo(-2, 2.2);
    ctx.lineTo(-9, 3.4);
    ctx.lineTo(-9, 1.5);
    ctx.lineTo(-2.2, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawCenter(ctx) {
  const { step } = metrics();
  const mid = pointOf(7, 7);
  const diamond = step * 1.12;
  const wedges = [
    [COLORS[0], [0, -diamond], [diamond, 0]],
    [COLORS[3], [diamond, 0], [0, diamond]],
    [COLORS[2], [0, diamond], [-diamond, 0]],
    [COLORS[1], [-diamond, 0], [0, -diamond]],
  ];
  wedges.forEach(([color, a, b]) => {
    ctx.beginPath();
    ctx.moveTo(mid.x, mid.y);
    ctx.lineTo(mid.x + a[0], mid.y + a[1]);
    ctx.lineTo(mid.x + b[0], mid.y + b[1]);
    ctx.closePath();
    ctx.fillStyle = color.hex;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.moveTo(mid.x, mid.y - diamond);
  ctx.lineTo(mid.x + diamond, mid.y);
  ctx.lineTo(mid.x, mid.y + diamond);
  ctx.lineTo(mid.x - diamond, mid.y);
  ctx.closePath();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawBoard(ctx, game, view) {
  const { step } = metrics();
  ctx.clearRect(0, 0, VIEW, VIEW);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, VIEW, VIEW);

  drawOctagon(ctx);

  game.active.forEach((side) => drawHangar(ctx, game, side));

  for (let i = 0; i < 52; i += 1) {
    const [r, c] = TRACK[i];
    drawPackedCell(ctx, r, c, COLORS[cellColor(i)]);
  }

  game.active.forEach((side) => drawHomeLane(ctx, side));
  drawCenter(ctx);
  ['tl', 'tr', 'bl', 'br'].forEach((corner) => drawCornerCut(ctx, corner));
  game.active.forEach((side) => drawTakeoff(ctx, side));
  octagonPath(ctx);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  const legal = new Set(view.legal || []);
  const planeScale = Math.max(0.3, step / 108);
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
        ctx.arc(p.x, p.y, step * 0.34, 0, Math.PI * 2);
        ctx.strokeStyle = '#f0c14a';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      const tilt = [-0.15, 1.35, 2.9, -1.7][side];
      drawPlane(ctx, p.x, p.y, COLORS[side], planeScale, tilt, glow);
    });
  });

  if (view.mover) {
    const p = pointOf(view.mover.coord[0], view.mover.coord[1]);
    drawPlane(ctx, p.x, p.y - (view.mover.lift || 0), COLORS[view.mover.side], planeScale + 0.04, 0, true);
  }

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
