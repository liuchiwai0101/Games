import { HEIGHT, WIDTH } from './game.js';

export const GLAZE_COLORS = ['#f0a04b', '#e85d4c', '#3ecf8e', '#6ea8ff', '#e48bb5'];

const GLAZES = [
  { lite: '#ffe3b0', base: '#f0a04b', deep: '#a85b16' },
  { lite: '#ffc7bb', base: '#e85d4c', deep: '#9a2f28' },
  { lite: '#d2ffe7', base: '#3ecf8e', deep: '#178454' },
  { lite: '#deebff', base: '#6ea8ff', deep: '#2d5fba' },
  { lite: '#ffd8ea', base: '#e48bb5', deep: '#a3507a' },
];

const ORBS = [
  { x: 90, y: 150, r: 80, c: 'rgba(240, 168, 80, 0.16)', p: 0.4 },
  { x: 390, y: 240, r: 100, c: 'rgba(232, 96, 78, 0.11)', p: 1.2 },
  { x: 160, y: 470, r: 90, c: 'rgba(96, 140, 230, 0.10)', p: 2.1 },
  { x: 400, y: 560, r: 70, c: 'rgba(240, 200, 120, 0.08)', p: 2.8 },
];

const stars = Array.from({ length: 72 }, (_, i) => ({
  x: (i * 79 + 17) % WIDTH,
  y: (i * 47 + 11) % HEIGHT,
  r: i % 7 === 0 ? 1.7 : 0.75,
  p: i * 0.7,
  speed: 0.4 + (i % 5) * 0.22,
}));

let sprites = null;

function traceRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  traceRoundRect(ctx, x, y, w, h, r);
}

function paintMaterial(ctx, glaze, tone) {
  ctx.save();
  roundRect(ctx, 0.5, 0.5, 53, 19, 3);
  ctx.clip();
  if (tone === 0) {
    for (let y = 2; y < 18; y += 3) {
      ctx.fillStyle = y % 6 === 2 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(2, y, 50, 1);
    }
  } else if (tone === 1) {
    for (let i = 0; i < 14; i += 1) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.28)' : 'rgba(80,10,8,0.28)';
      ctx.fillRect(4 + (i * 7) % 46, 3 + (i % 4) * 4, 1.6, 1.6);
    }
  } else if (tone === 2) {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    for (let x = -8; x < 60; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, 20);
      ctx.lineTo(x + 14, 0);
      ctx.stroke();
    }
  } else if (tone === 3) {
    const glass = ctx.createLinearGradient(0, 0, 53, 0);
    glass.addColorStop(0, 'rgba(255,255,255,0)');
    glass.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    glass.addColorStop(0.55, 'rgba(255,255,255,0)');
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, 53, 20);
  } else {
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.arc(8 + (i % 4) * 12, 5 + Math.floor(i / 4) * 9, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const gloss = ctx.createLinearGradient(0, 0, 0, 10);
  gloss.addColorStop(0, 'rgba(255,255,255,0.5)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(1, 1, 51, 8);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(1, 15, 51, 4);
  ctx.fillStyle = glaze.lite;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(3, 2, 16, 1.4);
  ctx.restore();
}

function makeSprites() {
  sprites = GLAZES.map((glaze, tone) => {
    const scale = 4;
    const canvas = document.createElement('canvas');
    canvas.width = 54 * scale;
    canvas.height = 20 * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    roundRect(ctx, 0.5, 0.5, 53, 19, 3);
    const body = ctx.createLinearGradient(0, 0, 53, 20);
    body.addColorStop(0, glaze.lite);
    body.addColorStop(0.38, glaze.base);
    body.addColorStop(1, glaze.deep);
    ctx.fillStyle = body;
    ctx.fill();
    paintMaterial(ctx, glaze, tone);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    roundRect(ctx, 0.6, 0.6, 52.6, 18.6, 3);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, 1.2, 1.2, 51.4, 17.2, 2.4);
    ctx.stroke();
    return canvas;
  });
}

function paintSky(ctx, time, level) {
  const washes = ['#12182e', '#1a1230', '#102033', '#1c1424', '#141820'];
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, washes[(level - 1) % washes.length]);
  sky.addColorStop(0.55, '#141226');
  sky.addColorStop(1, '#2a1218');
  ctx.fillStyle = sky;
  ctx.fillRect(-40, -40, WIDTH + 80, HEIGHT + 80);
  for (const orb of ORBS) {
    const y = orb.y + Math.sin(time / 1400 + orb.p) * 18;
    const x = orb.x + Math.cos(time / 1800 + orb.p) * 14;
    const glow = ctx.createRadialGradient(x, y, 4, x, y, orb.r);
    glow.addColorStop(0, orb.c);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, orb.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const sweep = ((time * 0.035) % (HEIGHT + 120)) - 60;
  const band = ctx.createLinearGradient(0, sweep, 0, sweep + 70);
  band.addColorStop(0, 'rgba(255,255,255,0)');
  band.addColorStop(0.5, 'rgba(240, 195, 106, 0.05)');
  band.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, sweep, WIDTH, 70);
  for (const star of stars) {
    const y = (star.y + time * 0.012 * star.speed) % HEIGHT;
    const twinkle = 0.2 + (Math.sin(time / 420 + star.p) + 1) * 0.28;
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = '#f7f1e4';
    ctx.beginPath();
    ctx.arc(star.x, y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(240, 195, 106, 0.05)';
  ctx.lineWidth = 1;
  const floor = (time * 0.02) % 28;
  for (let y = 430 + floor; y < HEIGHT; y += 28) {
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(WIDTH - 18, y + 10);
    ctx.stroke();
  }
}

function paintArena(ctx, paddleY) {
  ctx.fillStyle = 'rgba(240, 195, 106, 0.85)';
  ctx.fillRect(0, 0, 8, HEIGHT);
  ctx.fillRect(WIDTH - 8, 0, 8, HEIGHT);
  const rail = ctx.createLinearGradient(0, 0, 8, 0);
  rail.addColorStop(0, '#6a4a28');
  rail.addColorStop(0.45, '#ffe3a6');
  rail.addColorStop(1, '#8a6234');
  ctx.fillStyle = rail;
  ctx.fillRect(0, 0, 8, HEIGHT);
  ctx.save();
  ctx.translate(WIDTH, 0);
  ctx.scale(-1, 1);
  ctx.fillRect(0, 0, 8, HEIGHT);
  ctx.restore();

  const danger = ctx.createLinearGradient(0, paddleY, 0, HEIGHT);
  danger.addColorStop(0, 'rgba(232, 93, 76, 0)');
  danger.addColorStop(1, 'rgba(232, 93, 76, 0.28)');
  ctx.fillStyle = danger;
  ctx.fillRect(8, paddleY, WIDTH - 16, HEIGHT - paddleY);

  ctx.strokeStyle = 'rgba(240, 195, 106, 0.55)';
  ctx.lineWidth = 2;
  const margin = 16;
  const leg = 18;
  const corners = [
    [margin, margin, 1, 1],
    [WIDTH - margin, margin, -1, 1],
    [margin, HEIGHT - margin, 1, -1],
    [WIDTH - margin, HEIGHT - margin, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + sx * leg, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * leg);
    ctx.stroke();
  }
}

function paintBricks(ctx, bricks, time, reduce, level) {
  if (!sprites) makeSprites();
  ctx.save();
  ctx.beginPath();
  let alive = 0;
  for (const brick of bricks) {
    if (!brick.hp) continue;
    alive += 1;
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    roundRect(ctx, brick.x + 1, brick.y + 3, brick.w, brick.h, 3);
    ctx.fill();
    ctx.drawImage(sprites[brick.tone % sprites.length], brick.x, brick.y, brick.w, brick.h);
    if (level > 1) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = GLAZE_COLORS[(brick.tone + level) % GLAZE_COLORS.length];
      ctx.fillRect(brick.x + 4, brick.y + brick.h - 4, brick.w - 8, 2);
      ctx.globalAlpha = 1;
    }
    traceRoundRect(ctx, brick.x, brick.y, brick.w, brick.h, 3);
  }
  if (!reduce && alive) {
    ctx.clip();
    const sweep = (time / 14) % (WIDTH + 120) - 60;
    const sheen = ctx.createLinearGradient(sweep, 0, sweep + 28, 40);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.34)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(sweep, 30, 28, 230);
  }
  ctx.restore();
}

function paintGhosts(ctx, ghosts) {
  if (!sprites) makeSprites();
  for (const ghost of ghosts) {
    const t = Math.max(0, ghost.life / ghost.max);
    ctx.save();
    ctx.globalAlpha = t;
    const cx = ghost.x + ghost.w / 2;
    const cy = ghost.y + ghost.h / 2;
    const scale = 1 + (1 - t) * 0.45;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.drawImage(sprites[ghost.tone % sprites.length], -ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    ctx.globalAlpha = t;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-ghost.w * 0.3, -ghost.h * 0.2);
    ctx.lineTo(ghost.w * 0.05, ghost.h * 0.05);
    ctx.lineTo(-ghost.w * 0.1, ghost.h * 0.35);
    ctx.moveTo(ghost.w * 0.15, -ghost.h * 0.3);
    ctx.lineTo(ghost.w * 0.28, ghost.h * 0.2);
    ctx.stroke();
    if (t > 0.55) {
      ctx.globalAlpha = (t - 0.55) * 1.4;
      ctx.fillStyle = '#fff';
      roundRect(ctx, -ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h, 3);
      ctx.fill();
    }
    ctx.restore();
  }
}

function paintParticles(ctx, particles) {
  for (const bit of particles) {
    const alpha = Math.max(0, bit.life / bit.max);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(bit.x, bit.y);
    ctx.rotate(bit.rot);
    ctx.fillStyle = bit.color;
    if (bit.kind === 'spark') {
      ctx.beginPath();
      ctx.arc(0, 0, bit.w / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-bit.w / 2, -bit.h / 2, bit.w, bit.h);
    }
    ctx.restore();
  }
}

function paintRipples(ctx, ripples) {
  for (const ripple of ripples) {
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
    ctx.strokeStyle = ripple.color;
    ctx.globalAlpha = Math.max(0, ripple.life / ripple.max);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function paintPaddle(ctx, paddle, punch) {
  const y = paddle.y - punch * 3;
  ctx.save();
  ctx.fillStyle = 'rgba(90, 48, 18, 0.95)';
  roundRect(ctx, paddle.x + 10, paddle.y + paddle.h - 2, paddle.w - 20, 16, 4);
  ctx.fill();
  const skirt = ctx.createLinearGradient(paddle.x, paddle.y, paddle.x, paddle.y + 30);
  skirt.addColorStop(0, '#c8883a');
  skirt.addColorStop(1, '#5c3416');
  ctx.fillStyle = skirt;
  roundRect(ctx, paddle.x + 10, paddle.y + paddle.h - 2, paddle.w - 20, 16, 4);
  ctx.fill();
  ctx.shadowColor = 'rgba(255, 206, 120, 0.95)';
  ctx.shadowBlur = 18 + punch * 20;
  roundRect(ctx, paddle.x, y, paddle.w, paddle.h, 4);
  const body = ctx.createLinearGradient(paddle.x, y, paddle.x, y + paddle.h + 8);
  body.addColorStop(0, '#fffaf0');
  body.addColorStop(0.42, '#ffe0a2');
  body.addColorStop(1, '#c47a28');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = punch > 0.2 ? '#fff' : 'rgba(255,255,255,0.85)';
  roundRect(ctx, paddle.x + 12, y + 2, paddle.w - 24, 3, 1.5);
  ctx.fill();
  ctx.restore();
}

function paintBall(ctx, state, fx, ratio) {
  const { ball } = state;
  const held = state.held && !state.lost;
  const bob = held && !fx.reduce ? Math.sin(fx.time / 180) * 3 : 0;
  const x = ball.x;
  const y = ball.y + bob;
  if (fx.trail.length > 1 && !held) {
    for (let i = 1; i < fx.trail.length; i += 1) {
      const from = fx.trail[i - 1];
      const to = fx.trail[i];
      const t = i / fx.trail.length;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.4 + t * (14 + ratio * 10);
      ctx.strokeStyle = ratio > 0.72
        ? `rgba(255, ${140 + t * 40}, 90, ${0.05 + t * 0.55})`
        : `rgba(255, 214, 150, ${0.04 + t * 0.5})`;
      ctx.stroke();
    }
  }
  if (!held && ratio > 0.4) {
    const angle = Math.atan2(ball.vy, ball.vx);
    const length = 8 + ratio * 28;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const streak = ctx.createLinearGradient(-length, 0, 0, 0);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(1, `rgba(255, 230, 190, ${0.2 + ratio * 0.45})`);
    ctx.fillStyle = streak;
    ctx.fillRect(-length, -2.2, length, 4.4);
    ctx.restore();
  }
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + ball.r + 7, ball.r * 0.95, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(x, y);
  ctx.scale(1 + fx.impact * 0.22, 1 + fx.impact * 0.22);
  const bloom = 18 + ratio * 14;
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, bloom);
  const hot = ratio > 0.75;
  glow.addColorStop(0, hot ? 'rgba(255, 170, 130, 0.7)' : 'rgba(255, 220, 170, 0.55)');
  glow.addColorStop(1, 'rgba(255, 220, 170, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, bloom, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(-2.2, -2.4, 1, 0, 0, ball.r);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.45, hot ? '#ffd0b8' : '#fff0d2');
  body.addColorStop(1, hot ? '#ff5a3c' : '#e8a04a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(-2.1, -2.2, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (held && !fx.reduce) {
    const pulse = (fx.time % 1000) / 1000;
    ctx.beginPath();
    ctx.arc(x, y, ball.r + 4 + pulse * 16, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 220, 160, ${1 - pulse})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function paintFloaters(ctx, floaters) {
  ctx.font = '800 18px "Noto Sans TC", "PingFang TC", "WenQuanYi Micro Hei", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  for (const item of floaters) {
    ctx.globalAlpha = Math.max(0, item.life / item.max);
    ctx.strokeStyle = 'rgba(10, 8, 16, 0.55)';
    ctx.strokeText(item.text, item.x, item.y);
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, item.x, item.y);
  }
  ctx.globalAlpha = 1;
}

function paintFlashes(ctx, flashes) {
  for (const flash of flashes) {
    const t = Math.max(0, flash.life / flash.max);
    const radius = flash.radius * (1.4 - t * 0.4);
    const glow = ctx.createRadialGradient(flash.x, flash.y, 2, flash.x, flash.y, radius);
    glow.addColorStop(0, `rgba(255,255,255,${0.85 * t})`);
    glow.addColorStop(0.35, flash.color);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = t;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(flash.x, flash.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function paintWash(ctx, fx) {
  if (fx.hurt > 0) {
    const wash = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 80, WIDTH / 2, HEIGHT / 2, 420);
    wash.addColorStop(0, 'rgba(255, 40, 40, 0)');
    wash.addColorStop(1, `rgba(160, 16, 24, ${0.5 * fx.hurt})`);
    ctx.fillStyle = wash;
    ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);
  }
  if (fx.flash > 0) {
    ctx.fillStyle = `rgba(255, 248, 236, ${0.72 * fx.flash})`;
    ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);
  }
  const vignette = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 180, WIDTH / 2, HEIGHT / 2, 460);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

export function drawFrame(ctx, { state, fx }) {
  const ratio = Math.min(1, Math.hypot(state.ball.vx, state.ball.vy) / 16);
  const shake = fx.reduce ? 0 : fx.shake;
  const sx = Math.sin(fx.time * 0.048) * shake;
  const sy = Math.cos(fx.time * 0.071) * shake * 0.65;
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.save();
  ctx.translate(sx, sy);
  paintSky(ctx, fx.time, state.level);
  paintArena(ctx, state.paddle.y);
  paintBricks(ctx, state.bricks, fx.time, fx.reduce, state.level);
  paintGhosts(ctx, fx.ghosts);
  paintParticles(ctx, fx.particles);
  paintFlashes(ctx, fx.flashes);
  paintRipples(ctx, fx.ripples);
  paintPaddle(ctx, state.paddle, fx.paddle);
  paintBall(ctx, state, fx, ratio);
  paintFloaters(ctx, fx.floaters);
  paintWash(ctx, fx);
  ctx.restore();
}
