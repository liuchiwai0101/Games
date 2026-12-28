import {
  CEILING_Y,
  DANGER_Y,
  HEIGHT,
  RADIUS,
  SHOOTER,
  WIDTH,
  cellCenter,
  colorById,
} from './game.js';

function bubbleGradient(ctx, x, y, tone) {
  const g = ctx.createRadialGradient(x - RADIUS * 0.35, y - RADIUS * 0.4, RADIUS * 0.12, x, y, RADIUS);
  g.addColorStop(0, '#fffdf8');
  g.addColorStop(0.18, tone.glow);
  g.addColorStop(0.55, tone.fill);
  g.addColorStop(1, tone.deep);
  return g;
}

export function drawBubble(ctx, x, y, color, scale = 1, alpha = 1) {
  const tone = colorById(color);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(0, 0, RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = bubbleGradient(ctx, 0, 0, tone);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(8, 16, 24, 0.35)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, RADIUS - 1.2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-RADIUS * 0.28, -RADIUS * 0.34, RADIUS * 0.3, RADIUS * 0.17, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(RADIUS * 0.22, RADIUS * 0.28, RADIUS * 0.16, RADIUS * 0.1, 0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fill();
  ctx.restore();
}

function drawWater(ctx, time, reduce) {
  const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  bg.addColorStop(0, '#12344a');
  bg.addColorStop(0.45, '#0b2436');
  bg.addColorStop(1, '#071824');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = ctx.createRadialGradient(WIDTH * 0.5, 40, 10, WIDTH * 0.5, 80, 220);
  glow.addColorStop(0, 'rgba(120, 210, 230, 0.22)');
  glow.addColorStop(1, 'rgba(120, 210, 230, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 7; i += 1) {
    const y = 80 + i * 78 + (reduce ? 0 : Math.sin(time / 900 + i) * 8);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= WIDTH; x += 16) {
      ctx.lineTo(x, y + Math.sin(x / 28 + time / 700 + i) * 6);
    }
    ctx.strokeStyle = '#9fe7f2';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();

  if (!reduce) {
    for (let i = 0; i < 18; i += 1) {
      const x = (i * 73 + time * 0.012 * (1 + (i % 3))) % WIDTH;
      const y = HEIGHT - ((time * 0.03 * (0.6 + (i % 5) * 0.1) + i * 47) % (HEIGHT + 20));
      ctx.globalAlpha = 0.18 + (i % 4) * 0.05;
      ctx.beginPath();
      ctx.arc(x, y, 1.4 + (i % 3), 0, Math.PI * 2);
      ctx.fillStyle = '#d8f7ff';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawCeiling(ctx, ceilingY, pulse) {
  ctx.fillStyle = '#1a120c';
  ctx.fillRect(0, 0, WIDTH, ceilingY);
  const gold = ctx.createLinearGradient(0, ceilingY - 16, 0, ceilingY + 4);
  gold.addColorStop(0, '#f3d48a');
  gold.addColorStop(0.5, '#b07a32');
  gold.addColorStop(1, '#6a4318');
  ctx.fillStyle = gold;
  ctx.fillRect(0, ceilingY - 10, WIDTH, 12);
  ctx.fillStyle = `rgba(255, 214, 140, ${0.18 + pulse * 0.35})`;
  ctx.fillRect(0, ceilingY - 2, WIDTH, 3);
  for (let x = 18; x < WIDTH; x += 36) {
    ctx.beginPath();
    ctx.arc(x, ceilingY - 4, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#f6e2b0';
    ctx.fill();
  }
}

function drawDanger(ctx, heat) {
  ctx.save();
  ctx.setLineDash([8, 7]);
  ctx.strokeStyle = heat > 0.45 ? `rgba(255, 96, 88, ${0.45 + heat * 0.5})` : 'rgba(232, 196, 122, 0.45)';
  ctx.lineWidth = heat > 0.45 ? 2.4 : 1.6;
  ctx.beginPath();
  ctx.moveTo(10, DANGER_Y);
  ctx.lineTo(WIDTH - 10, DANGER_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '700 11px "Noto Sans TC", sans-serif';
  ctx.fillStyle = heat > 0.45 ? '#ffb4ac' : 'rgba(232, 210, 160, 0.7)';
  ctx.fillText('底線', 12, DANGER_Y - 6);
  ctx.restore();
}

function drawDragon(ctx, angle, time, reduce) {
  const bob = reduce ? 0 : Math.sin(time / 280) * 1.6;
  ctx.save();
  ctx.translate(SHOOTER.x, SHOOTER.y + 20 + bob);

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 24, 50, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(angle + Math.PI / 2);
  const body = ctx.createLinearGradient(0, -36, 0, 28);
  body.addColorStop(0, '#ffe3a0');
  body.addColorStop(0.28, '#e25a3c');
  body.addColorStop(1, '#7a1c22');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -38);
  ctx.bezierCurveTo(18, -30, 24, -8, 20, 10);
  ctx.bezierCurveTo(16, 28, 8, 32, 0, 32);
  ctx.bezierCurveTo(-8, 32, -16, 28, -20, 10);
  ctx.bezierCurveTo(-24, -8, -18, -30, 0, -38);
  ctx.fill();

  ctx.fillStyle = '#f6e2b0';
  ctx.beginPath();
  ctx.moveTo(-7, -32);
  ctx.lineTo(-18, -52);
  ctx.lineTo(-1, -36);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(7, -32);
  ctx.lineTo(18, -52);
  ctx.lineTo(1, -36);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#c43a2c';
  ctx.beginPath();
  ctx.moveTo(-5, -30);
  ctx.lineTo(-12, -44);
  ctx.lineTo(-1, -34);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5, -30);
  ctx.lineTo(12, -44);
  ctx.lineTo(1, -34);
  ctx.fill();

  ctx.fillStyle = '#fff8ea';
  ctx.beginPath();
  ctx.ellipse(-7.2, -16, 4.6, 5.6, 0, 0, Math.PI * 2);
  ctx.ellipse(7.2, -16, 4.6, 5.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a120c';
  ctx.beginPath();
  ctx.arc(-6.3, -15.2, 2.2, 0, Math.PI * 2);
  ctx.arc(8.1, -15.2, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-5.6, -16.1, 0.8, 0, Math.PI * 2);
  ctx.arc(8.8, -16.1, 0.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#f6e2b0';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -6);
  ctx.quadraticCurveTo(-24, -1, -28, 10);
  ctx.moveTo(11, -6);
  ctx.quadraticCurveTo(24, -1, 28, 10);
  ctx.stroke();

  ctx.fillStyle = '#f0b429';
  ctx.beginPath();
  ctx.ellipse(0, -4, 5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawAim(ctx, preview, color) {
  if (!preview) return;
  ctx.save();
  preview.dots.forEach((dot, index) => {
    const t = index / Math.max(1, preview.dots.length - 1);
    ctx.globalAlpha = 0.25 + (1 - t) * 0.7;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = colorById(color).glow;
    ctx.fill();
  });
  if (preview.land) {
    ctx.globalAlpha = 0.38;
    drawBubble(ctx, preview.land.center.x, preview.land.center.y, color, 0.92, 0.38);
  }
  ctx.restore();
}

export function drawFrame(ctx, view) {
  const {
    game,
    time,
    reduce,
    dpr,
    shake,
    ceilingY,
    shot,
    preview,
    angle,
    particles,
    floaters,
    falling,
    popping,
    flash,
    dangerHeat,
  } = view;

  const ox = shake ? (Math.random() - 0.5) * shake : 0;
  const oy = shake ? (Math.random() - 0.5) * shake : 0;
  ctx.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
  drawWater(ctx, time, reduce);
  drawCeiling(ctx, ceilingY, dangerHeat);
  drawDanger(ctx, dangerHeat);

  for (const cell of game.grid.values()) {
    const pos = cellCenter(cell.row, cell.col, game.topWide, ceilingY);
    drawBubble(ctx, pos.x, pos.y, cell.color);
  }

  for (const bit of popping) {
    const t = 1 - bit.life / bit.max;
    drawBubble(ctx, bit.x, bit.y, bit.color, 1 + t * 0.35, 1 - t);
  }

  for (const bit of falling) {
    drawBubble(ctx, bit.x, bit.y, bit.color, 1, Math.max(0.2, bit.life / bit.max));
  }

  if (preview && !shot) drawAim(ctx, preview, game.current);

  drawDragon(ctx, angle, time, reduce);

  if (!shot) drawBubble(ctx, SHOOTER.x, SHOOTER.y, game.current);
  if (shot) drawBubble(ctx, shot.x, shot.y, shot.color);

  drawBubble(ctx, WIDTH - 36, HEIGHT - 28, game.next, 0.72);

  ctx.save();
  ctx.font = '700 11px "Noto Sans TC", sans-serif';
  ctx.fillStyle = 'rgba(244, 226, 186, 0.8)';
  ctx.fillText('下一顆', WIDTH - 62, HEIGHT - 50);
  ctx.restore();

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.font = '800 20px Outfit, "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.max);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';

  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 244, 214, ${flash * 0.28})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  const vignette = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, HEIGHT * 0.28, WIDTH / 2, HEIGHT / 2, HEIGHT * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
