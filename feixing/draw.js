import {
  COLORS, FINISH, HOME, coordOf,
} from './game.js';

export const VIEW = 720;
const UNIT = 10;
const OCT = { l: 96, t: 96, r: 624, b: 624, cut: 120 };
const CX = 360;
const CY = 360;

export function metrics() {
  return { pad: 12, step: 30 };
}

function isHangar(r, c) {
  return r < 0 || c < 0 || r > 80 || c > 80;
}

function hangarPoint(r, c) {
  const side = r < 0 && c > 80 ? 0 : r < 0 && c < 0 ? 1 : r > 80 && c < 0 ? 2 : 3;
  const plane = side === 0
    ? (r + 2) * 2 + (c - 90)
    : side === 1
      ? (r + 2) * 2 + (c + 2)
      : side === 2
        ? (r - 90) * 2 + (c + 2)
        : (r - 90) * 2 + (c - 90);
  const origin = [
    { x: 668, y: 28 },
    { x: 28, y: 28 },
    { x: 28, y: 668 },
    { x: 668, y: 668 },
  ][side];
  return {
    x: origin.x + (plane % 2) * 24,
    y: origin.y + Math.floor(plane / 2) * 24,
    step: 30,
  };
}

export function pointOf(r, c) {
  if (isHangar(r, c)) return hangarPoint(r, c);
  return { x: c * UNIT, y: r * UNIT, step: 30 };
}

export function hitPlane(game, x, y) {
  let best = -1;
  let bestD = 22;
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

function octagonPath(ctx) {
  const { l, t, r, b, cut } = OCT;
  ctx.beginPath();
  ctx.moveTo(l + cut, t);
  ctx.lineTo(r - cut, t);
  ctx.lineTo(r, t + cut);
  ctx.lineTo(r, b - cut);
  ctx.lineTo(r - cut, b);
  ctx.lineTo(l + cut, b);
  ctx.lineTo(l, b - cut);
  ctx.lineTo(l, t + cut);
  ctx.closePath();
}

function fillStrokeRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color.hex;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(40, 28, 16, 0.38)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function spot(ctx, x, y, radius = 6.4) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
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
  return {
    x: (points[0].x + points[1].x + points[2].x) / 3,
    y: (points[0].y + points[1].y + points[2].y) / 3,
  };
}

function drawGlyph(ctx, x, y, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(0.62, 0.62);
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

const R = COLORS[0];
const G = COLORS[1];
const B = COLORS[2];
const Y = COLORS[3];

function drawOuterEnds(ctx) {
  [[260, B], [300, G], [340, R], [380, Y], [420, B]].forEach(([x, color]) => {
    fillStrokeRect(ctx, x, OCT.t, 40, 62, color);
    spot(ctx, x + 20, OCT.t + 31, 7);
  });
  [[260, R], [300, G], [340, B], [380, Y], [420, R]].forEach(([x, color]) => {
    fillStrokeRect(ctx, x, OCT.b - 62, 40, 62, color);
    spot(ctx, x + 20, OCT.b - 31, 7);
  });
  [[260, Y], [300, R], [340, G], [380, B], [420, Y]].forEach(([y, color]) => {
    fillStrokeRect(ctx, OCT.l, y, 62, 40, color);
    spot(ctx, OCT.l + 31, y + 20, 7);
  });
  [[260, G], [300, R], [340, Y], [380, B], [420, G]].forEach(([y, color]) => {
    fillStrokeRect(ctx, OCT.r - 62, y, 62, 40, color);
    spot(ctx, OCT.r - 31, y + 20, 7);
  });
}

function drawArmSides(ctx) {
  const rows = [158, 192, 226];
  rows.forEach((y, i) => {
    fillStrokeRect(ctx, 248, y, 80, 34, [R, G, B][i]);
    spot(ctx, 288, y + 17, 7);
    fillStrokeRect(ctx, 392, y, 80, 34, [R, Y, B][i]);
    spot(ctx, 432, y + 17, 7);
    const by = 720 - y - 34;
    fillStrokeRect(ctx, 248, by, 80, 34, [G, B, Y][i]);
    spot(ctx, 288, by + 17, 7);
    fillStrokeRect(ctx, 392, by, 80, 34, [Y, B, G][i]);
    spot(ctx, 432, by + 17, 7);
  });
  const cols = [158, 192, 226];
  cols.forEach((x, i) => {
    fillStrokeRect(ctx, x, 248, 34, 80, [Y, B, R][i]);
    spot(ctx, x + 17, 288, 7);
    fillStrokeRect(ctx, x, 392, 34, 80, [Y, G, B][i]);
    spot(ctx, x + 17, 432, 7);
    const rx = 720 - x - 34;
    fillStrokeRect(ctx, rx, 248, 34, 80, [G, R, Y][i]);
    spot(ctx, rx + 17, 288, 7);
    fillStrokeRect(ctx, rx, 392, 34, 80, [B, G, R][i]);
    spot(ctx, rx + 17, 432, 7);
  });
}

function drawHomeStrip(ctx, side) {
  const color = COLORS[side];
  const strips = [
    { x: 340, y: 96, w: 40, h: 206 },
    { x: 96, y: 340, w: 206, h: 40 },
    { x: 340, y: 418, w: 40, h: 206 },
    { x: 418, y: 340, w: 206, h: 40 },
  ];
  const s = strips[side];
  ctx.fillStyle = color.hex;
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(s.x + 0.5, s.y + 0.5, s.w - 1, s.h - 1);
  spot(ctx, [360, 127, 360, 593][side], [127, 360, 593, 360][side], 7);
  HOME[side].forEach(([r, c]) => {
    const p = pointOf(r, c);
    spot(ctx, p.x, p.y, 7);
  });
  ctx.fillStyle = color.hex;
  ctx.beginPath();
  if (side === 0) {
    ctx.moveTo(328, 302);
    ctx.lineTo(392, 302);
    ctx.lineTo(360, 324);
  } else if (side === 1) {
    ctx.moveTo(302, 328);
    ctx.lineTo(302, 392);
    ctx.lineTo(324, 360);
  } else if (side === 2) {
    ctx.moveTo(328, 418);
    ctx.lineTo(392, 418);
    ctx.lineTo(360, 396);
  } else {
    ctx.moveTo(418, 328);
    ctx.lineTo(418, 392);
    ctx.lineTo(396, 360);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.stroke();
  const arrowSpot = [[360, 312], [312, 360], [360, 408], [408, 360]][side];
  spot(ctx, arrowSpot[0], arrowSpot[1], 6.5);
}

function drawCenter(ctx) {
  const d = 38;
  const wedges = [
    [R, [0, -d], [d, 0]],
    [Y, [d, 0], [0, d]],
    [B, [0, d], [-d, 0]],
    [G, [-d, 0], [0, -d]],
  ];
  wedges.forEach(([color, a, b]) => {
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(CX + a[0], CY + a[1]);
    ctx.lineTo(CX + b[0], CY + b[1]);
    ctx.closePath();
    ctx.fillStyle = color.hex;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.moveTo(CX, CY - d);
  ctx.lineTo(CX + d, CY);
  ctx.lineTo(CX, CY + d);
  ctx.lineTo(CX - d, CY);
  ctx.closePath();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawCornerClusters(ctx) {
  ctx.save();
  octagonPath(ctx);
  ctx.clip();

  // TL joins the top arm to the left arm along the diagonal cut.
  fillStrokeRect(ctx, 140, 140, 108, 108, G);
  drawTriangle(ctx, [
    { x: 156, y: 156 }, { x: 216, y: 96 }, { x: 216, y: 156 },
  ], Y);
  drawTriangle(ctx, [
    { x: 96, y: 216 }, { x: 156, y: 156 }, { x: 156, y: 216 },
  ], B);
  fillStrokeRect(ctx, 216, 96, 44, 62, Y);
  drawGlyph(ctx, 232, 112, Math.PI);
  fillStrokeRect(ctx, 176, 140, 40, 36, R);
  spot(ctx, 196, 158, 6);
  fillStrokeRect(ctx, 216, 140, 32, 36, G);
  spot(ctx, 232, 158, 6);
  fillStrokeRect(ctx, 140, 176, 36, 40, B);
  spot(ctx, 158, 196, 6);
  fillStrokeRect(ctx, 176, 176, 40, 40, G);
  spot(ctx, 196, 196, 6);
  fillStrokeRect(ctx, 216, 176, 32, 40, R);
  spot(ctx, 232, 196, 6);
  fillStrokeRect(ctx, 96, 216, 62, 44, B);
  drawGlyph(ctx, 112, 232, -Math.PI / 2);
  fillStrokeRect(ctx, 140, 216, 36, 32, Y);
  spot(ctx, 158, 232, 6);
  fillStrokeRect(ctx, 176, 216, 40, 32, G);
  spot(ctx, 196, 232, 6);
  fillStrokeRect(ctx, 216, 216, 32, 32, B);
  spot(ctx, 232, 232, 6);
  drawTriangle(ctx, [
    { x: 140, y: 248 }, { x: 176, y: 248 }, { x: 158, y: 270 },
  ], Y);
  spot(ctx, 158, 256, 5);

  // TR
  fillStrokeRect(ctx, 472, 140, 108, 108, Y);
  drawTriangle(ctx, [
    { x: 504, y: 96 }, { x: 564, y: 156 }, { x: 504, y: 156 },
  ], G);
  drawTriangle(ctx, [
    { x: 564, y: 156 }, { x: 624, y: 216 }, { x: 564, y: 216 },
  ], B);
  fillStrokeRect(ctx, 460, 96, 44, 62, G);
  drawGlyph(ctx, 488, 112, Math.PI);
  fillStrokeRect(ctx, 472, 140, 32, 36, R);
  spot(ctx, 488, 158, 6);
  fillStrokeRect(ctx, 504, 140, 40, 36, Y);
  spot(ctx, 524, 158, 6);
  fillStrokeRect(ctx, 472, 176, 32, 40, B);
  spot(ctx, 488, 196, 6);
  fillStrokeRect(ctx, 504, 176, 40, 40, G);
  spot(ctx, 524, 196, 6);
  fillStrokeRect(ctx, 544, 176, 36, 40, R);
  spot(ctx, 562, 196, 6);
  fillStrokeRect(ctx, 562, 216, 62, 44, B);
  drawGlyph(ctx, 608, 232, Math.PI / 2);
  fillStrokeRect(ctx, 472, 216, 32, 32, G);
  spot(ctx, 488, 232, 6);
  fillStrokeRect(ctx, 504, 216, 40, 32, R);
  spot(ctx, 524, 232, 6);
  fillStrokeRect(ctx, 544, 216, 36, 32, Y);
  spot(ctx, 562, 232, 6);
  drawTriangle(ctx, [
    { x: 544, y: 248 }, { x: 580, y: 248 }, { x: 562, y: 270 },
  ], B);
  spot(ctx, 562, 256, 5);

  // BL
  fillStrokeRect(ctx, 140, 472, 108, 108, B);
  drawTriangle(ctx, [
    { x: 156, y: 564 }, { x: 216, y: 624 }, { x: 216, y: 564 },
  ], Y);
  drawTriangle(ctx, [
    { x: 96, y: 504 }, { x: 156, y: 504 }, { x: 156, y: 564 },
  ], R);
  fillStrokeRect(ctx, 216, 562, 44, 62, Y);
  drawGlyph(ctx, 232, 608, 0);
  fillStrokeRect(ctx, 176, 544, 40, 36, B);
  spot(ctx, 196, 562, 6);
  fillStrokeRect(ctx, 216, 544, 32, 36, G);
  spot(ctx, 232, 562, 6);
  fillStrokeRect(ctx, 140, 504, 36, 40, Y);
  spot(ctx, 158, 524, 6);
  fillStrokeRect(ctx, 176, 504, 40, 40, G);
  spot(ctx, 196, 524, 6);
  fillStrokeRect(ctx, 216, 504, 32, 40, B);
  spot(ctx, 232, 524, 6);
  fillStrokeRect(ctx, 96, 460, 62, 44, R);
  drawGlyph(ctx, 112, 488, -Math.PI / 2);
  fillStrokeRect(ctx, 140, 472, 36, 32, R);
  spot(ctx, 158, 488, 6);
  fillStrokeRect(ctx, 176, 472, 40, 32, G);
  spot(ctx, 196, 488, 6);
  fillStrokeRect(ctx, 216, 472, 32, 32, Y);
  spot(ctx, 232, 488, 6);
  drawTriangle(ctx, [
    { x: 140, y: 472 }, { x: 176, y: 472 }, { x: 158, y: 450 },
  ], R);
  spot(ctx, 158, 464, 5);

  // BR
  fillStrokeRect(ctx, 472, 472, 108, 108, R);
  drawTriangle(ctx, [
    { x: 504, y: 624 }, { x: 564, y: 564 }, { x: 504, y: 564 },
  ], G);
  drawTriangle(ctx, [
    { x: 564, y: 504 }, { x: 624, y: 504 }, { x: 564, y: 564 },
  ], R);
  fillStrokeRect(ctx, 460, 562, 44, 62, G);
  drawGlyph(ctx, 488, 608, 0);
  fillStrokeRect(ctx, 472, 544, 32, 36, Y);
  spot(ctx, 488, 562, 6);
  fillStrokeRect(ctx, 504, 544, 40, 36, B);
  spot(ctx, 524, 562, 6);
  fillStrokeRect(ctx, 472, 504, 32, 40, R);
  spot(ctx, 488, 524, 6);
  fillStrokeRect(ctx, 504, 504, 40, 40, G);
  spot(ctx, 524, 524, 6);
  fillStrokeRect(ctx, 544, 504, 36, 40, Y);
  spot(ctx, 562, 524, 6);
  fillStrokeRect(ctx, 562, 460, 62, 44, R);
  drawGlyph(ctx, 608, 488, Math.PI / 2);
  fillStrokeRect(ctx, 472, 472, 32, 32, B);
  spot(ctx, 488, 488, 6);
  fillStrokeRect(ctx, 504, 472, 40, 32, G);
  spot(ctx, 524, 488, 6);
  fillStrokeRect(ctx, 544, 472, 36, 32, R);
  spot(ctx, 562, 488, 6);
  drawTriangle(ctx, [
    { x: 544, y: 472 }, { x: 580, y: 472 }, { x: 562, y: 450 },
  ], G);
  spot(ctx, 562, 464, 5);

  ctx.restore();
}

function drawFlightMarks(ctx) {
  const marks = [
    { color: Y, x1: 214, y1: 300, x2: 312, y2: 300 },
    { color: Y, x1: 236, y1: 312, x2: 236, y2: 268 },
    { color: G, x1: 506, y1: 300, x2: 408, y2: 300 },
    { color: G, x1: 484, y1: 268, x2: 484, y2: 312 },
    { color: R, x1: 312, y1: 420, x2: 214, y2: 420 },
    { color: R, x1: 236, y1: 408, x2: 236, y2: 452 },
    { color: B, x1: 408, y1: 420, x2: 506, y2: 420 },
    { color: B, x1: 484, y1: 452, x2: 484, y2: 408 },
  ];
  marks.forEach((mark) => {
    const ang = Math.atan2(mark.y2 - mark.y1, mark.x2 - mark.x1);
    ctx.save();
    ctx.strokeStyle = mark.color.deep;
    ctx.fillStyle = mark.color.deep;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(mark.x2, mark.y2);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-3, 4);
    ctx.lineTo(-3, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });
}

function hangarBox(side) {
  const a = pointOf(...coordOf(side, -1, 0));
  const b = pointOf(...coordOf(side, -1, 3));
  const pad = 12;
  const x = Math.min(a.x, b.x) - pad;
  const y = Math.min(a.y, b.y) - pad;
  return { x, y, size: Math.abs(b.x - a.x) + pad * 2 };
}

function drawHangar(ctx, game, side) {
  const color = COLORS[side];
  const box = hangarBox(side);
  ctx.fillStyle = '#fff';
  roundRect(ctx, box.x, box.y, box.size, box.size, 6);
  ctx.fill();
  ctx.strokeStyle = color.deep;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    const [r, c] = coordOf(side, -1, i);
    const p = pointOf(r, c);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = color.hex;
    ctx.fill();
    if (game.planes[side][i].progress >= FINISH) {
      ctx.fillStyle = '#fff';
      ctx.font = '700 9px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('至', p.x, p.y + 0.5);
      ctx.textBaseline = 'alphabetic';
    }
  }
}

export function drawBoard(ctx, game, view) {
  ctx.clearRect(0, 0, VIEW, VIEW);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, VIEW, VIEW);

  octagonPath(ctx);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  game.active.forEach((side) => drawHangar(ctx, game, side));

  ctx.save();
  octagonPath(ctx);
  ctx.clip();
  drawOuterEnds(ctx);
  drawArmSides(ctx);
  drawCornerClusters(ctx);
  [0, 1, 2, 3].forEach((side) => drawHomeStrip(ctx, side));
  drawCenter(ctx);
  drawFlightMarks(ctx);
  ctx.restore();

  octagonPath(ctx);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  const legal = new Set(view.legal || []);
  const planeScale = 0.3;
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
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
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
