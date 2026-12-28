import {
  COLORS, FINISH, HANGARS, HOME, START, TRACK, cellColor, coordOf, flightOf,
} from './game.js';

export const VIEW = 720;
const PAD = 22;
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
  let bestD = step * 0.62;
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
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.beginPath();
  ctx.ellipse(-1.2, -6.2, 1.6, 3.4, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function circuitPad(ctx, r, c, color, kind) {
  const { step } = metrics();
  const p = pointOf(r, c);
  const radius = kind === 'start' ? step * 0.36 : step * 0.32;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius + 1.6, 0, Math.PI * 2);
  ctx.fillStyle = '#f4ead4';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 24, 10, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#fffaf1';
  ctx.fill();
  if (kind === 'start') {
    ctx.strokeStyle = '#fff4cc';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius + 3.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color.deep;
    ctx.font = `700 ${Math.max(9, step * 0.22)}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('起', p.x, p.y + 0.5);
    ctx.textBaseline = 'alphabetic';
  } else if (kind === 'flight') {
    ctx.strokeStyle = color.deep;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius + 2.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function homeTile(ctx, r, c, color, inward) {
  const { step } = metrics();
  const p = pointOf(r, c);
  const w = step * 0.7;
  const h = step * 0.7;
  roundRect(ctx, p.x - w / 2, p.y - h / 2, w, h, step * 0.16);
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(inward);
  ctx.fillStyle = 'rgba(255,250,241,0.92)';
  ctx.beginPath();
  ctx.moveTo(step * 0.14, 0);
  ctx.lineTo(-step * 0.07, step * 0.09);
  ctx.lineTo(-step * 0.07, -step * 0.09);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function hangarBox(hangar) {
  const { pad, step } = metrics();
  return {
    x: pad + hangar.c * step,
    y: pad + hangar.r * step,
    size: step * 6,
  };
}

function hangarSpot(ctx, r, c, color) {
  const { step } = metrics();
  const p = pointOf(r, c);
  const radius = step * 0.32;
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius + 1.6, 0, Math.PI * 2);
  ctx.fillStyle = '#f4ead4';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#fffaf1';
  ctx.fill();
}

function takeoffAnchor(side) {
  const hangar = HANGARS[side];
  const start = TRACK[START[side]];
  const dest = pointOf(start[0], start[1]);
  const fromCell = {
    0: [hangar.r + 5, hangar.c + 1],
    1: [hangar.r + 4, hangar.c + 5],
    2: [hangar.r, hangar.c + 4],
    3: [hangar.r + 1, hangar.c],
  }[side];
  const from = pointOf(fromCell[0], fromCell[1]);
  return { from, dest };
}

function drawTakeoff(ctx, side) {
  const color = COLORS[side];
  const { step } = metrics();
  const { from, dest } = takeoffAnchor(side);
  const ang = Math.atan2(dest.y - from.y, dest.x - from.x);
  const gap = step * 0.42;
  const tipX = dest.x - Math.cos(ang) * gap;
  const tipY = dest.y - Math.sin(ang) * gap;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#fff6d8';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.translate(tipX, tipY);
  ctx.rotate(ang);
  ctx.fillStyle = color.deep;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-6, 6.5);
  ctx.lineTo(-6, -6.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCircuitBed(ctx) {
  const { step } = metrics();
  ctx.beginPath();
  TRACK.forEach(([r, c], index) => {
    const p = pointOf(r, c);
    if (index === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e2d0a8';
  ctx.lineWidth = step * 0.7;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(138, 104, 16, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawHomeLane(ctx, side) {
  const color = COLORS[side];
  const lane = HOME[side];
  const first = pointOf(lane[0][0], lane[0][1]);
  const last = pointOf(lane[5][0], lane[5][1]);
  const { step } = metrics();
  ctx.save();
  ctx.strokeStyle = color.soft;
  ctx.lineWidth = step * 0.78;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.strokeStyle = color.hex;
  ctx.lineWidth = step * 0.62;
  ctx.stroke();
  ctx.restore();
  const inward = Math.atan2(last.y - first.y, last.x - first.x);
  lane.forEach(([r, c]) => homeTile(ctx, r, c, color, inward));
}

export function drawBoard(ctx, game, view) {
  const { step } = metrics();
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
    const box = hangarBox(hangar);
    const wash = ctx.createLinearGradient(box.x, box.y, box.x + box.size, box.y + box.size);
    wash.addColorStop(0, color.soft);
    wash.addColorStop(1, color.hex);
    ctx.fillStyle = wash;
    roundRect(ctx, box.x, box.y, box.size, box.size, step * 0.28);
    ctx.fill();
    ctx.strokeStyle = color.deep;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const [r, c] = coordOf(side, -1, i);
      hangarSpot(ctx, r, c, color);
      if (game.planes[side][i].progress >= FINISH) {
        const p = pointOf(r, c);
        ctx.fillStyle = color.deep;
        ctx.font = '700 12px "ZCOOL XiaoWei", "Noto Sans TC", serif';
        ctx.textAlign = 'center';
        ctx.fillText('至', p.x, p.y + 4);
      }
    }
    const caption = `${color.name}機場`;
    const labelY = hangar.r === 0 ? box.y + step * 0.52 : box.y + box.size - step * 0.52;
    ctx.font = `700 ${Math.max(12, step * 0.28)}px "Noto Sans TC", sans-serif`;
    ctx.fillStyle = color.deep;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, box.x + box.size / 2, labelY);
    ctx.textBaseline = 'alphabetic';
  });

  drawCircuitBed(ctx);

  const startSet = new Set(START);
  const flightSet = new Set(game.active.map((side) => TRACK.findIndex((cell) => (
    cell[0] === flightOf(side).from[0] && cell[1] === flightOf(side).from[1]
  ))));

  for (let i = 0; i < 52; i += 1) {
    const [r, c] = TRACK[i];
    const kind = startSet.has(i) ? 'start' : flightSet.has(i) ? 'flight' : 'track';
    circuitPad(ctx, r, c, COLORS[cellColor(i)], kind);
  }

  game.active.forEach((side) => drawTakeoff(ctx, side));

  game.active.forEach((side) => {
    drawHomeLane(ctx, side);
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
  const planeScale = Math.max(0.46, step / 82);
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
        ctx.arc(p.x, p.y, step * 0.38, 0, Math.PI * 2);
        ctx.strokeStyle = '#fff4c8';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      const tilt = [-0.15, 1.35, 2.9, -1.7][side];
      drawPlane(ctx, p.x, p.y, COLORS[side], planeScale, tilt, glow);
    });
  });

  if (view.mover) {
    const p = pointOf(view.mover.coord[0], view.mover.coord[1]);
    drawPlane(ctx, p.x, p.y - (view.mover.lift || 0), COLORS[view.mover.side], planeScale + 0.08, 0, true);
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
