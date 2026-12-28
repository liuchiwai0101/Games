import { COLS, HEIGHT, HIDDEN, ROWS, cellsOf, ghostY } from './game.js';

export const PALETTE = {
  I: { fill: '#3ec8d8', deep: '#0e6f7c', light: '#d8fbff', glow: 'rgba(62, 200, 216, 0.55)' },
  O: { fill: '#e8c15a', deep: '#9a7420', light: '#fff4cc', glow: 'rgba(232, 193, 90, 0.55)' },
  T: { fill: '#c46ad8', deep: '#6d2d82', light: '#f3d4ff', glow: 'rgba(196, 106, 216, 0.5)' },
  S: { fill: '#4ecb7a', deep: '#1d7a42', light: '#d8ffe6', glow: 'rgba(78, 203, 122, 0.5)' },
  Z: { fill: '#e24b4b', deep: '#8a1e22', light: '#ffd0cc', glow: 'rgba(226, 75, 75, 0.5)' },
  J: { fill: '#4d7dff', deep: '#1d3f9a', light: '#d6e2ff', glow: 'rgba(77, 125, 255, 0.5)' },
  L: { fill: '#f08a3a', deep: '#9a4a12', light: '#ffe0c4', glow: 'rgba(240, 138, 58, 0.5)' },
};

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

export function drawBlock(ctx, x, y, size, type, alpha = 1, ghost = false) {
  const pal = PALETTE[type] || PALETTE.I;
  const pad = Math.max(1, size * 0.08);
  const bx = x + pad;
  const by = y + pad;
  const bw = size - pad * 2;
  const bh = size - pad * 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (ghost) {
    roundRect(ctx, bx, by, bw, bh, size * 0.18);
    ctx.fillStyle = pal.fill;
    ctx.globalAlpha = alpha * 0.38;
    ctx.fill();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = pal.light;
    ctx.lineWidth = Math.max(1.4, size * 0.06);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = size * 0.28;
  const body = ctx.createLinearGradient(bx, by, bx, by + bh);
  body.addColorStop(0, pal.light);
  body.addColorStop(0.22, pal.fill);
  body.addColorStop(1, pal.deep);
  roundRect(ctx, bx, by, bw, bh, size * 0.18);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(20, 10, 8, 0.45)';
  ctx.lineWidth = Math.max(1, size * 0.04);
  ctx.stroke();
  const shine = ctx.createLinearGradient(bx, by, bx, by + bh * 0.48);
  shine.addColorStop(0, 'rgba(255,255,255,0.55)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  roundRect(ctx, bx + bw * 0.12, by + bh * 0.08, bw * 0.76, bh * 0.32, size * 0.12);
  ctx.fillStyle = shine;
  ctx.fill();
  ctx.restore();
}

function drawWell(ctx, w, h, cell, time, reduce) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#241612');
  bg.addColorStop(0.45, '#140e0c');
  bg.addColorStop(1, '#0b0807');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalAlpha = 0.07;
  for (let i = 0; i < 18; i += 1) {
    ctx.strokeStyle = i % 2 ? '#e4c27a' : '#7a2a22';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const y = (i * 37) % h;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.3, y + 8, w * 0.7, y - 8, w, y + 3);
    ctx.stroke();
  }
  ctx.restore();

  const lamp = ctx.createRadialGradient(w * 0.78, h * 0.08, 8, w * 0.78, h * 0.08, w * 0.7);
  lamp.addColorStop(0, 'rgba(255, 214, 140, 0.2)');
  lamp.addColorStop(1, 'rgba(255, 214, 140, 0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  ctx.strokeStyle = 'rgba(228, 194, 122, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 1; x < COLS; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * cell + 0.5, 0);
    ctx.lineTo(x * cell + 0.5, h);
    ctx.stroke();
  }
  for (let y = 1; y < ROWS; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * cell + 0.5);
    ctx.lineTo(w, y * cell + 0.5);
    ctx.stroke();
  }

  if (!reduce) {
    const sweep = ((time * 0.04) % (h + 80)) - 40;
    const band = ctx.createLinearGradient(0, sweep - 30, 0, sweep + 30);
    band.addColorStop(0, 'rgba(255, 220, 160, 0)');
    band.addColorStop(0.5, 'rgba(255, 220, 160, 0.05)');
    band.addColorStop(1, 'rgba(255, 220, 160, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, sweep - 30, w, 60);
  }

  ctx.strokeStyle = 'rgba(228, 194, 122, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);
  ctx.strokeStyle = 'rgba(180, 40, 32, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(4, 4, w - 8, h - 8);
}

export function drawBoard(ctx, view) {
  const { cell, time, reduce, board, piece, flashRows, lockFlash, shake } = view;
  const w = COLS * cell;
  const h = ROWS * cell;
  const dpr = view.dpr || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const ox = reduce ? 0 : (Math.random() - 0.5) * (shake || 0);
  const oy = reduce ? 0 : (Math.random() - 0.5) * (shake || 0);
  ctx.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
  drawWell(ctx, w, h, cell, time, reduce);

  for (let y = HIDDEN; y < HEIGHT; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const type = board[y][x];
      if (!type) continue;
      const flash = flashRows && flashRows.includes(y);
      drawBlock(ctx, x * cell, (y - HIDDEN) * cell, cell, type, flash ? 0.35 + Math.abs(Math.sin(time / 40)) * 0.65 : 1);
    }
  }

  if (piece) {
    const gy = ghostY(board, piece);
    if (gy !== piece.y) {
      for (const [x, y] of cellsOf({ ...piece, y: gy })) {
        if (y >= HIDDEN) drawBlock(ctx, x * cell, (y - HIDDEN) * cell, cell, piece.type, 1, true);
      }
    }
    for (const [x, y] of cellsOf(piece)) {
      if (y >= HIDDEN) drawBlock(ctx, x * cell, (y - HIDDEN) * cell, cell, piece.type, lockFlash ? 0.72 : 1);
    }
  }

  for (const p of view.particles || []) {
    const life = Math.max(0, p.life / p.max);
    ctx.save();
    ctx.globalAlpha = life;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.kind === 'spark') {
      ctx.beginPath();
      ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.restore();
  }

  for (const ring of view.rings || []) {
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    ctx.strokeStyle = ring.color;
    ctx.globalAlpha = Math.max(0, ring.life / ring.max);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.font = `800 ${Math.round(cell * 0.7)}px Outfit, "Noto Sans TC", sans-serif`;
  ctx.textAlign = 'center';
  for (const floater of view.floaters || []) {
    ctx.globalAlpha = Math.max(0, floater.life / floater.max);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;

  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

export function drawPreview(canvas, type, dpr) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  if (!type) return;
  const cell = size / 5;
  const shapes = {
    I: [[0, 1], [1, 1], [2, 1], [3, 1]],
    O: [[1, 1], [2, 1], [1, 2], [2, 2]],
    T: [[1, 1], [0, 2], [1, 2], [2, 2]],
    S: [[1, 1], [2, 1], [0, 2], [1, 2]],
    Z: [[0, 1], [1, 1], [1, 2], [2, 2]],
    J: [[0, 1], [0, 2], [1, 2], [2, 2]],
    L: [[2, 1], [0, 2], [1, 2], [2, 2]],
  };
  const cells = shapes[type];
  const minX = Math.min(...cells.map((c) => c[0]));
  const maxX = Math.max(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1]));
  const maxY = Math.max(...cells.map((c) => c[1]));
  const ox = (size - (maxX - minX + 1) * cell) / 2 - minX * cell;
  const oy = (size - (maxY - minY + 1) * cell) / 2 - minY * cell;
  for (const [x, y] of cells) drawBlock(ctx, ox + x * cell, oy + y * cell, cell, type);
}
