export const VIEW = 760;
export const PAD = 48;
export const CELL = (VIEW - PAD * 2) / 8;

const FILES = 'abcdefgh';
let feltGrain = null;

export function cellCenter(index) {
  const col = index % 8;
  const row = Math.floor(index / 8);
  return {
    x: PAD + (col + 0.5) * CELL,
    y: PAD + (row + 0.5) * CELL,
  };
}

export function indexAt(x, y) {
  const col = Math.floor((x - PAD) / CELL);
  const row = Math.floor((y - PAD) / CELL);
  if (col < 0 || row < 0 || col > 7 || row > 7) return -1;
  return row * 8 + col;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function grain() {
  if (feltGrain) return feltGrain;
  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 180;
  const g = canvas.getContext('2d');
  const image = g.createImageData(180, 180);
  let seed = 20261210;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < image.data.length; i += 4) {
    const tone = 90 + rnd() * 80;
    image.data[i] = tone;
    image.data[i + 1] = tone + 8;
    image.data[i + 2] = tone;
    image.data[i + 3] = rnd() * 42;
  }
  g.putImageData(image, 0, 0);
  feltGrain = canvas;
  return canvas;
}

function paintFelt(ctx, time, reduce) {
  roundRect(ctx, 10, 10, VIEW - 20, VIEW - 20, 28);
  const outer = ctx.createLinearGradient(0, 0, VIEW, VIEW);
  outer.addColorStop(0, '#1a3d2e');
  outer.addColorStop(0.5, '#0e2a20');
  outer.addColorStop(1, '#081810');
  ctx.fillStyle = outer;
  ctx.fill();

  const board = PAD - 10;
  const size = CELL * 8 + 20;
  roundRect(ctx, board, board, size, size, 12);
  const felt = ctx.createRadialGradient(VIEW * 0.5, VIEW * 0.42, 30, VIEW * 0.5, VIEW * 0.5, VIEW * 0.62);
  felt.addColorStop(0, '#1f8a56');
  felt.addColorStop(0.55, '#146b43');
  felt.addColorStop(1, '#0c4e32');
  ctx.fillStyle = felt;
  ctx.fill();

  ctx.save();
  roundRect(ctx, board, board, size, size, 12);
  ctx.clip();
  ctx.globalAlpha = 0.55;
  const noise = grain();
  for (let y = board; y < board + size; y += noise.height) {
    for (let x = board; x < board + size; x += noise.width) ctx.drawImage(noise, x, y);
  }
  ctx.restore();

  if (!reduce) {
    ctx.save();
    roundRect(ctx, board, board, size, size, 12);
    ctx.clip();
    const sweep = ((time * 0.018) % (VIEW + 180)) - 90;
    const band = ctx.createLinearGradient(sweep, 0, sweep + 110, VIEW);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.5, 'rgba(255, 244, 214, 0.05)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(sweep, 0, 110, VIEW);
    ctx.restore();
  }

  const vig = ctx.createRadialGradient(VIEW / 2, VIEW / 2, CELL * 2.2, VIEW / 2, VIEW / 2, VIEW * 0.58);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW, VIEW);

  ctx.strokeStyle = 'rgba(224, 193, 122, 0.55)';
  ctx.lineWidth = 2;
  roundRect(ctx, board + 1, board + 1, size - 2, size - 2, 12);
  ctx.stroke();
}

function paintGrid(ctx) {
  const left = PAD;
  const right = PAD + CELL * 8;
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 8; i += 1) {
    const p = PAD + i * CELL;
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.moveTo(left, p + 1);
    ctx.lineTo(right, p + 1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p + 1, left);
    ctx.lineTo(p + 1, right);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 28, 16, 0.55)';
    ctx.beginPath();
    ctx.moveTo(left, p);
    ctx.lineTo(right, p);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p, left);
    ctx.lineTo(p, right);
    ctx.stroke();
  }
}

function paintWells(ctx) {
  for (let i = 0; i < 64; i += 1) {
    const { x, y } = cellCenter(i);
    ctx.beginPath();
    ctx.arc(x, y + 1, CELL * 0.4, 0, Math.PI * 2);
    const well = ctx.createRadialGradient(x - 4, y - 6, 2, x, y + 2, CELL * 0.4);
    well.addColorStop(0, 'rgba(0,0,0,0.22)');
    well.addColorStop(0.72, 'rgba(0,0,0,0.16)');
    well.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = well;
    ctx.fill();
  }
}

function paintLabels(ctx) {
  ctx.font = '600 15px Outfit, "Noto Sans TC", "WenQuanYi Micro Hei", sans-serif';
  ctx.fillStyle = 'rgba(232, 214, 170, 0.78)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 8; i += 1) {
    const across = cellCenter(i).x;
    const down = cellCenter(i * 8).y;
    ctx.fillText(FILES[i], across, VIEW - 24);
    ctx.fillText(String(i + 1), 24, down);
    ctx.fillText(String(i + 1), VIEW - 24, down);
  }
}

function screw(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 4.2, 0, Math.PI * 2);
  const metal = ctx.createRadialGradient(x - 1.2, y - 1.2, 0.4, x, y, 4.2);
  metal.addColorStop(0, '#f6ead0');
  metal.addColorStop(0.55, '#c6a15e');
  metal.addColorStop(1, '#6d5228');
  ctx.fillStyle = metal;
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 48, 20, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 2.1, y);
  ctx.lineTo(x + 2.1, y);
  ctx.stroke();
}

function paintHardware(ctx) {
  const inset = 30;
  screw(ctx, inset, inset);
  screw(ctx, VIEW - inset, inset);
  screw(ctx, inset, VIEW - inset);
  screw(ctx, VIEW - inset, VIEW - inset);
}

function cellWash(ctx, index, color) {
  if (index < 0) return;
  const { x, y } = cellCenter(index);
  ctx.fillStyle = color;
  roundRect(ctx, x - CELL * 0.46, y - CELL * 0.46, CELL * 0.92, CELL * 0.92, 8);
  ctx.fill();
}

function ring(ctx, index, radius, color, width, alpha) {
  const { x, y } = cellCenter(index);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawDisc(ctx, x, y, radius, side, sx, lift, pop, alpha) {
  if (!side || pop < 0.02) return;
  const r = radius * Math.min(1.12, Math.max(0, pop));
  const scale = Math.max(0.055, Math.abs(sx));
  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.save();
  ctx.translate(x, y + r * 0.82);
  ctx.scale(scale, 0.3);
  const shadow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
  shadow.addColorStop(0, 'rgba(0,0,0,0.42)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y - lift);
  if (scale < 0.8) {
    const ew = Math.max(r * 0.15, r * (0.46 - scale));
    const edge = ctx.createLinearGradient(-ew, 0, ew, 0);
    if (side === 1) {
      edge.addColorStop(0, '#0c0d10');
      edge.addColorStop(0.4, '#8d949c');
      edge.addColorStop(0.5, '#e4e8ec');
      edge.addColorStop(0.6, '#5e656d');
      edge.addColorStop(1, '#0c0d10');
    } else {
      edge.addColorStop(0, '#8a7560');
      edge.addColorStop(0.38, '#f7f1e6');
      edge.addColorStop(0.5, '#ffffff');
      edge.addColorStop(0.64, '#e7d8c0');
      edge.addColorStop(1, '#8a7560');
    }
    ctx.fillStyle = edge;
    roundRect(ctx, -ew, -r, ew * 2, r * 2, Math.min(ew, r));
    ctx.fill();
  }

  ctx.scale(scale, 1);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  const body = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.08, r * 0.12, r * 0.16, r * 1.05);
  if (side === 1) {
    body.addColorStop(0, '#a2aab2');
    body.addColorStop(0.2, '#4c545c');
    body.addColorStop(0.58, '#1a1d22');
    body.addColorStop(1, '#050608');
  } else {
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.28, '#f8f3ea');
    body.addColorStop(0.68, '#e7d9c4');
    body.addColorStop(1, '#c9b89f');
  }
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = Math.max(1.25, r * 0.055);
  ctx.strokeStyle = side === 1 ? 'rgba(255,255,255,0.18)' : 'rgba(120, 92, 58, 0.4)';
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(-r * 0.28, -r * 0.32, r * 0.34, r * 0.15, -0.7, 0, Math.PI * 2);
  const spec = ctx.createRadialGradient(-r * 0.28, -r * 0.32, 0, -r * 0.28, -r * 0.32, r * 0.36);
  spec.addColorStop(0, side === 1 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.95)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.fill();

  const shade = ctx.createLinearGradient(0, r * 0.1, 0, r);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, side === 1 ? 'rgba(0,0,0,0.55)' : 'rgba(92, 70, 40, 0.24)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function paintCursor(ctx, index) {
  const { x, y } = cellCenter(index);
  const h = CELL * 0.42;
  const arm = 14;
  ctx.strokeStyle = '#f3e6c4';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'square';
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sy] of corners) {
    const cx = x + sx * h;
    const cy = y + sy * h;
    ctx.beginPath();
    ctx.moveTo(cx - sx * arm, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy - sy * arm);
    ctx.stroke();
  }
}

function paintBits(ctx, model) {
  for (const ripple of model.ripples) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ripple.life / ripple.max);
    ctx.strokeStyle = ripple.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const bit of model.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, bit.life / bit.max);
    ctx.fillStyle = bit.color;
    ctx.translate(bit.x, bit.y);
    if (bit.kind === 'spark') {
      ctx.rotate(bit.rot);
      ctx.fillRect(-bit.w / 2, -bit.h / 2, bit.w, bit.h);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, bit.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.font = '800 22px Outfit, "Noto Sans TC", "WenQuanYi Micro Hei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  for (const floater of model.floaters) {
    ctx.globalAlpha = Math.max(0, floater.life / floater.max);
    ctx.strokeStyle = 'rgba(8, 24, 16, 0.75)';
    ctx.strokeText(floater.text, floater.x, floater.y);
    ctx.fillStyle = '#fff6df';
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;
}

export function drawScene(ctx, model) {
  const radius = CELL * 0.355;
  ctx.save();
  if (model.shake > 0.15) {
    ctx.translate(Math.sin(model.time * 0.09) * model.shake, Math.cos(model.time * 0.13) * model.shake * 0.6);
  }
  paintFelt(ctx, model.time, model.reduce);
  paintWells(ctx);
  paintGrid(ctx);
  paintLabels(ctx);
  paintHardware(ctx);

  if (model.hover >= 0 && model.phase === 'play') cellWash(ctx, model.hover, 'rgba(255, 248, 230, 0.07)');
  if (model.denyIndex >= 0 && model.denyAlpha > 0) {
    cellWash(ctx, model.denyIndex, `rgba(120, 42, 28, ${0.28 * model.denyAlpha})`);
  }

  const pulse = model.reduce ? 0.7 : 0.55 + 0.45 * Math.sin(model.time / 280);
  for (const index of model.hints) {
    if (index === model.hover || index === model.suggest) continue;
    const { x, y } = cellCenter(index);
    ctx.beginPath();
    ctx.fillStyle = `rgba(243, 230, 196, ${0.16 + pulse * 0.1})`;
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = `rgba(255, 248, 230, ${0.82 + pulse * 0.15})`;
    ctx.arc(x, y, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = `rgba(120, 86, 40, ${0.35 + pulse * 0.2})`;
    ctx.stroke();
  }

  for (let i = 0; i < 64; i += 1) {
    const pose = model.poses[i];
    if (!pose.side) continue;
    const { x, y } = cellCenter(i);
    drawDisc(ctx, x, y, radius, pose.side, pose.sx, pose.lift, pose.pop, 1);
  }

  for (const index of model.preview) {
    const alpha = model.reduce ? 0.8 : 0.45 + pulse * 0.4;
    ring(ctx, index, radius + 3, 'rgba(243, 230, 196, 0.95)', 2.4, alpha);
  }

  if (model.suggest >= 0) {
    const { x, y } = cellCenter(model.suggest);
    const alpha = model.reduce ? 0.55 : 0.35 + pulse * 0.25;
    drawDisc(ctx, x, y, radius, model.suggestSide, 1, 0, 1, alpha);
    ring(ctx, model.suggest, radius + 5, '#fff6df', 2.6, 0.95);
    for (const index of model.suggestFlips) ring(ctx, index, radius + 3, '#f0e2c0', 2.2, 0.85);
  } else if (model.hover >= 0 && model.hoverSide && model.phase === 'play') {
    const { x, y } = cellCenter(model.hover);
    drawDisc(ctx, x, y, radius, model.hoverSide, 1, 0, 1, 0.4);
  }

  if (model.last >= 0 && model.poses[model.last]?.side) {
    ring(ctx, model.last, radius + 4, '#f3e6c4', 2.2, 0.9);
  }
  if (model.showCursor && model.cursor >= 0 && model.phase === 'play') paintCursor(ctx, model.cursor);
  paintBits(ctx, model);
  ctx.restore();
}
