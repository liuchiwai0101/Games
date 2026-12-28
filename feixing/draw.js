import {
  COLORS, FINISH, HANGARS, HOME, START, TRACK, cellColor, coordOf, flightOf,
} from './game.js';

export const VIEW = 720;
const PAD = 18;
const GRID = 19;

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

function drawMiniPlane(ctx, x, y, color, scale, tilt) {
  drawPlane(ctx, x, y, color, scale, tilt, false);
}

function isTriangleCell(r, c) {
  return (r === 2 || r === 16) && (c === 2 || c === 16);
}

function triangleFacing(r, c) {
  if (r === 2 && c === 2) return Math.PI * 1.25;
  if (r === 2 && c === 16) return Math.PI * 1.75;
  if (r === 16 && c === 2) return Math.PI * 0.75;
  return Math.PI * 0.25;
}

function triangleColor(r, c) {
  if (r === 2 && c === 2) return COLORS[3];
  if (r === 2 && c === 16) return COLORS[1];
  if (r === 16 && c === 2) return COLORS[0];
  return COLORS[2];
}

function drawCircleCell(ctx, r, c, color, start) {
  const { step } = metrics();
  const p = pointOf(r, c);
  const radius = step * 0.34;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  if (start) {
    ctx.strokeStyle = color.deep;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius + 2.4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawSquareCell(ctx, r, c, color) {
  const { step } = metrics();
  const p = pointOf(r, c);
  const size = step * 0.7;
  roundRect(ctx, p.x - size / 2, p.y - size / 2, size, size, step * 0.1);
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, size * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
}

function drawTriangleCell(ctx, r, c) {
  const { step } = metrics();
  const p = pointOf(r, c);
  const color = triangleColor(r, c);
  const reach = step * 1.05;
  const ang = triangleFacing(r, c);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(reach, 0);
  ctx.lineTo(-reach * 0.7, reach * 0.78);
  ctx.lineTo(-reach * 0.7, -reach * 0.78);
  ctx.closePath();
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  drawMiniPlane(ctx, p.x - Math.cos(ang) * step * 0.12, p.y - Math.sin(ang) * step * 0.12, {
    hex: '#fffaf1', deep: '#3a2a18', soft: '#ffffff',
  }, Math.max(0.32, step / 108), ang + Math.PI / 2);
}

function hangarBox(side) {
  const hangar = HANGARS[side];
  const a = pointOf(hangar.r, hangar.c);
  const b = pointOf(hangar.r + 1, hangar.c + 1);
  const { step } = metrics();
  const pad = step * 0.18;
  return {
    x: a.x - step * 0.42 - pad,
    y: a.y - step * 0.42 - pad,
    size: (b.x - a.x) + step * 0.84 + pad * 2,
  };
}

function drawHangar(ctx, game, side) {
  const color = COLORS[side];
  const box = hangarBox(side);
  const { step } = metrics();
  ctx.fillStyle = '#fff';
  roundRect(ctx, box.x, box.y, box.size, box.size, step * 0.22);
  ctx.fill();
  ctx.strokeStyle = color.hex;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    const [r, c] = coordOf(side, -1, i);
    const p = pointOf(r, c);
    ctx.beginPath();
    ctx.arc(p.x, p.y, step * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = color.hex;
    ctx.fill();
    if (game.planes[side][i].progress >= FINISH) {
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${Math.max(9, step * 0.28)}px "Noto Sans TC", sans-serif`;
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
    0: { x: box.x, y: box.y + box.size },
    1: { x: box.x + box.size, y: box.y + box.size },
    2: { x: box.x + box.size, y: box.y },
    3: { x: box.x, y: box.y },
  }[side];
  const ang = Math.atan2(dest.y - from.y, dest.x - from.x);
  const tipX = dest.x - Math.cos(ang) * 16;
  const tipY = dest.y - Math.sin(ang) * 16;
  ctx.save();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.translate(tipX, tipY);
  ctx.rotate(ang);
  ctx.fillStyle = color.deep;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-4, 4.5);
  ctx.lineTo(-4, -4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHomeLane(ctx, side) {
  const color = COLORS[side];
  const lane = HOME[side];
  const first = pointOf(lane[0][0], lane[0][1]);
  const last = pointOf(lane[5][0], lane[5][1]);
  const inward = Math.atan2(last.y - first.y, last.x - first.x);
  const { step } = metrics();
  lane.forEach(([r, c]) => {
    const p = pointOf(r, c);
    const radius = step * 0.32;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color.hex;
    ctx.fill();
    ctx.strokeStyle = color.deep;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(inward);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(step * 0.12, 0);
    ctx.lineTo(-step * 0.06, step * 0.08);
    ctx.lineTo(-step * 0.06, -step * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });
}

function drawOctagon(ctx) {
  const { pad, step } = metrics();
  const outer = pad + step * 1.7;
  const inner = VIEW - outer;
  const cut = step * 2.15;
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
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

export function drawBoard(ctx, game, view) {
  const { step } = metrics();
  ctx.clearRect(0, 0, VIEW, VIEW);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, VIEW, VIEW);

  drawOctagon(ctx);

  game.active.forEach((side) => drawHangar(ctx, game, side));
  game.active.forEach((side) => drawTakeoff(ctx, side));

  const startSet = new Set(START);
  const flightSet = new Set(game.active.map((side) => TRACK.findIndex((cell) => (
    cell[0] === flightOf(side).from[0] && cell[1] === flightOf(side).from[1]
  ))));

  for (let i = 0; i < 52; i += 1) {
    const [r, c] = TRACK[i];
    const color = COLORS[cellColor(i)];
    if (isTriangleCell(r, c)) drawTriangleCell(ctx, r, c);
    else if (startSet.has(i) || flightSet.has(i)) drawSquareCell(ctx, r, c, color);
    else drawCircleCell(ctx, r, c, color, false);
  }

  game.active.forEach((side) => drawHomeLane(ctx, side));

  const mid = pointOf(9, 9);
  const diamond = step * 0.92;
  const wedges = [
    [COLORS[0], [-diamond, 0], [0, -diamond], [diamond, 0]],
    [COLORS[3], [0, -diamond], [diamond, 0], [0, diamond]],
    [COLORS[2], [diamond, 0], [0, diamond], [-diamond, 0]],
    [COLORS[1], [0, diamond], [-diamond, 0], [0, -diamond]],
  ];
  wedges.forEach(([color, a, b, c]) => {
    ctx.beginPath();
    ctx.moveTo(mid.x + a[0], mid.y + a[1]);
    ctx.lineTo(mid.x + b[0], mid.y + b[1]);
    ctx.lineTo(mid.x + c[0], mid.y + c[1]);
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

  const legal = new Set(view.legal || []);
  const planeScale = Math.max(0.34, step / 96);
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
        ctx.arc(p.x, p.y, step * 0.4, 0, Math.PI * 2);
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
    drawPlane(ctx, p.x, p.y - (view.mover.lift || 0), COLORS[view.mover.side], planeScale + 0.06, 0, true);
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
