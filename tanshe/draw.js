import { GRID } from './game.js';

export const VIEW = 720;
export const UNIT = VIEW / GRID;

const FLIES = Array.from({ length: 16 }, (_, i) => ({
  x: (i * 113 + 40) % VIEW,
  y: (i * 67 + 24) % VIEW,
  p: i * 1.3,
  r: i % 4 === 0 ? 2.2 : 1.3,
}));

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function samplePath(points) {
  if (points.length < 2) return points.slice();
  if (points.length === 2) {
    const out = [];
    for (let s = 0; s <= 8; s += 1) {
      const t = s / 8;
      out.push({
        x: points[0].x + (points[1].x - points[0].x) * t,
        y: points[0].y + (points[1].y - points[0].y) * t,
      });
    }
    return out;
  }
  const out = [];
  const steps = 6;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let s = 0; s < steps; s += 1) out.push(catmull(p0, p1, p2, p3, s / steps));
  }
  out.push(points[points.length - 1]);
  return out;
}

function pathOf(samples, from = 0, to = samples.length - 1) {
  const path = new Path2D();
  const start = Math.max(0, from);
  const end = Math.min(samples.length - 1, to);
  path.moveTo(samples[start].x, samples[start].y);
  for (let i = start + 1; i <= end; i += 1) path.lineTo(samples[i].x, samples[i].y);
  return path;
}

function paintGarden(ctx, time, reduce) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW);
  sky.addColorStop(0, '#102820');
  sky.addColorStop(0.45, '#0c1c18');
  sky.addColorStop(1, '#071410');
  ctx.fillStyle = sky;
  ctx.fillRect(-30, -30, VIEW + 60, VIEW + 60);

  const moonX = VIEW * 0.78;
  const moonY = VIEW * 0.16;
  const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 210);
  halo.addColorStop(0, 'rgba(255, 246, 220, 0.95)');
  halo.addColorStop(0.16, 'rgba(255, 236, 196, 0.28)');
  halo.addColorStop(1, 'rgba(255, 236, 196, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f7f1df';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(18, 40, 32, 0.16)';
  ctx.beginPath();
  ctx.arc(moonX + 12, moonY - 8, 28, 0, Math.PI * 2);
  ctx.fill();

  const wind = reduce ? 0 : Math.sin(time / 1100);
  ctx.lineCap = 'round';
  const stalks = [
    { x: 46, lean: -18, shade: 'rgba(18, 58, 44, 0.55)' },
    { x: 92, lean: 10, shade: 'rgba(22, 72, 54, 0.4)' },
    { x: VIEW - 58, lean: 16, shade: 'rgba(18, 58, 44, 0.5)' },
    { x: VIEW - 108, lean: -8, shade: 'rgba(22, 72, 54, 0.34)' },
  ];
  for (const stalk of stalks) {
    ctx.strokeStyle = stalk.shade;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(stalk.x, VIEW + 10);
    for (let y = VIEW; y > -20; y -= 36) {
      const sway = wind * (10 + (VIEW - y) * 0.02) + stalk.lean * (1 - y / VIEW);
      ctx.lineTo(stalk.x + sway, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(8, 28, 22, 0.45)';
    ctx.lineWidth = 3;
    for (let y = 80; y < VIEW; y += 78) {
      const sway = wind * (10 + (VIEW - y) * 0.02) + stalk.lean * (1 - y / VIEW);
      ctx.beginPath();
      ctx.moveTo(stalk.x + sway - 7, y);
      ctx.lineTo(stalk.x + sway + 7, y);
      ctx.stroke();
    }
  }

  const drift = reduce ? 80 : (time * 0.03) % (VIEW + 160);
  const mist = ctx.createLinearGradient(0, drift - 80, 0, drift + 40);
  mist.addColorStop(0, 'rgba(210, 255, 236, 0)');
  mist.addColorStop(0.5, 'rgba(210, 255, 236, 0.05)');
  mist.addColorStop(1, 'rgba(210, 255, 236, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, drift - 80, VIEW, 120);

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
        ctx.fillRect(x * UNIT, y * UNIT, UNIT, UNIT);
      }
    }
  }

  for (const fly of FLIES) {
    const y = reduce ? fly.y : (fly.y + time * 0.012 * fly.p) % VIEW;
    const x = fly.x + (reduce ? 0 : Math.sin(time / 700 + fly.p) * 10);
    const alpha = 0.25 + (Math.sin(time / 380 + fly.p) + 1) * 0.28;
    ctx.globalAlpha = reduce ? 0.45 : alpha;
    ctx.fillStyle = '#e7ffd8';
    ctx.beginPath();
    ctx.arc(x, y, fly.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintFrame(ctx, hurt) {
  ctx.strokeStyle = hurt > 0.05 ? `rgba(255, 92, 104, ${0.35 + hurt * 0.6})` : 'rgba(186, 236, 214, 0.4)';
  ctx.lineWidth = hurt > 0.05 ? 6 : 3;
  ctx.strokeRect(10, 10, VIEW - 20, VIEW - 20);
  ctx.strokeStyle = 'rgba(231, 215, 161, 0.55)';
  ctx.lineWidth = 2;
  const m = 22;
  const leg = 26;
  const corners = [
    [m, m, 1, 1],
    [VIEW - m, m, -1, 1],
    [m, VIEW - m, 1, -1],
    [VIEW - m, VIEW - m, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + sx * leg, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * leg);
    ctx.stroke();
  }
}

function paintSnake(ctx, samples, time, flash, reduce) {
  const path = pathOf(samples);
  const front = pathOf(samples, 0, Math.max(1, Math.floor(samples.length * 0.72)));
  const tail = pathOf(samples, Math.floor(samples.length * 0.55));
  const headPt = samples[0];
  const tailPt = samples[samples.length - 1];
  const grad = ctx.createLinearGradient(headPt.x, headPt.y, tailPt.x, tailPt.y);
  grad.addColorStop(0, '#f4fff9');
  grad.addColorStop(0.18, '#7eecc0');
  grad.addColorStop(0.62, '#1f9a68');
  grad.addColorStop(1, '#0c4e38');

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.filter = 'blur(8px)';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.lineWidth = UNIT * 0.78;
  ctx.stroke(path);
  ctx.filter = 'none';
  ctx.strokeStyle = '#083226';
  ctx.lineWidth = UNIT * 0.34;
  ctx.stroke(tail);
  ctx.strokeStyle = 'rgba(5, 24, 18, 0.95)';
  ctx.lineWidth = UNIT * 0.64;
  ctx.stroke(path);
  ctx.strokeStyle = grad;
  ctx.lineWidth = UNIT * 0.5;
  ctx.stroke(path);
  ctx.lineWidth = UNIT * 0.58;
  ctx.stroke(front);
  ctx.strokeStyle = 'rgba(244, 255, 250, 0.34)';
  ctx.lineWidth = UNIT * 0.14;
  ctx.stroke(path);
  if (!reduce) {
    ctx.setLineDash([UNIT * 0.35, UNIT * 1.5]);
    ctx.lineDashOffset = -time / 14;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = UNIT * 0.08;
    ctx.stroke(path);
    ctx.setLineDash([]);
  }
  if (flash > 0) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${flash * 0.55})`;
    ctx.lineWidth = UNIT * 0.32;
    ctx.stroke(path);
  }
  ctx.restore();

  const stride = Math.max(5, Math.floor(samples.length / 28));
  for (let i = 8; i < samples.length - 2; i += stride) {
    const p = samples[i];
    const n = samples[i - 1];
    const ang = Math.atan2(n.y - p.y, n.x - p.x);
    const t = i / (samples.length - 1);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    ctx.fillStyle = `rgba(8, 48, 34, ${0.16 + t * 0.2})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, UNIT * 0.16, UNIT * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const head = samples[0];
  const neck = samples[Math.min(4, samples.length - 1)];
  const angle = Math.atan2(head.y - neck.y, head.x - neck.x);
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(angle);
  const r = UNIT * 0.5;
  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.3, r * 0.1, 0, 0, r * 1.1);
  body.addColorStop(0, '#fbfffd');
  body.addColorStop(0.42, '#8cf0c4');
  body.addColorStop(1, '#178a5c');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(UNIT * 0.08, 0, r * 1.08, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(5, 28, 20, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const blink = (time % 3400) > 3180 ? 0.18 : 1;
  ctx.fillStyle = '#f4fff8';
  ctx.beginPath();
  ctx.ellipse(r * 0.2, -r * 0.36, r * 0.26, r * 0.32 * blink, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.2, r * 0.36, r * 0.26, r * 0.32 * blink, 0, 0, Math.PI * 2);
  ctx.fill();
  if (blink > 0.5) {
    ctx.fillStyle = '#10241c';
    ctx.beginPath();
    ctx.arc(r * 0.32, -r * 0.36, r * 0.13, 0, Math.PI * 2);
    ctx.arc(r * 0.32, r * 0.36, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 0.37, -r * 0.44, r * 0.05, 0, Math.PI * 2);
    ctx.arc(r * 0.37, r * 0.28, r * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  if (Math.sin(time / 80) > 0.15) {
    ctx.strokeStyle = '#ff5d6c';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 1.05, 0);
    ctx.lineTo(r * 1.55, 0);
    ctx.moveTo(r * 1.42, 0);
    ctx.lineTo(r * 1.82, -r * 0.24);
    ctx.moveTo(r * 1.42, 0);
    ctx.lineTo(r * 1.82, r * 0.24);
    ctx.stroke();
  }
  ctx.restore();
}

function paintFruit(ctx, food, time, born, reduce) {
  if (!food) return;
  const x = (food.x + 0.5) * UNIT;
  const y = (food.y + 0.5) * UNIT;
  const age = Math.min(1, Math.max(0, time - born) / 280);
  const pop = 0.35 + 0.65 * (1 - (1 - age) ** 3);
  const bob = reduce ? 0 : Math.sin(time / 260) * UNIT * 0.07;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(pop, pop);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, UNIT * 0.85);
  glow.addColorStop(0, 'rgba(255, 150, 80, 0.55)');
  glow.addColorStop(1, 'rgba(255, 150, 80, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, UNIT * 0.85, 0, Math.PI * 2);
  ctx.fill();

  if (!reduce) {
    const pulse = (time % 1500) / 1500;
    ctx.globalAlpha = 1 - pulse;
    ctx.strokeStyle = 'rgba(255, 196, 140, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, UNIT * (0.32 + pulse * 0.42), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, UNIT * 0.28, UNIT * 0.18, UNIT * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  const fruit = ctx.createRadialGradient(-UNIT * 0.08, -UNIT * 0.1, 2, 0, 0, UNIT * 0.32);
  fruit.addColorStop(0, '#ffe7c4');
  fruit.addColorStop(0.45, '#ff8a3d');
  fruit.addColorStop(1, '#d6452a');
  ctx.fillStyle = fruit;
  ctx.beginPath();
  ctx.arc(0, 0, UNIT * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-UNIT * 0.08, -UNIT * 0.08, UNIT * 0.07, UNIT * 0.04, -0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#237246';
  ctx.beginPath();
  ctx.ellipse(0, -UNIT * 0.28, UNIT * 0.05, UNIT * 0.1, 0, 0, Math.PI * 2);
  ctx.ellipse(-UNIT * 0.1, -UNIT * 0.24, UNIT * 0.1, UNIT * 0.045, -0.8, 0, Math.PI * 2);
  ctx.ellipse(UNIT * 0.1, -UNIT * 0.24, UNIT * 0.1, UNIT * 0.045, 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintBits(ctx, view) {
  for (const bit of view.particles) {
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
  for (const ripple of view.ripples) {
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
    ctx.strokeStyle = ripple.color;
    ctx.globalAlpha = Math.max(0, ripple.life / ripple.max);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.font = '800 28px Outfit, "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  for (const floater of view.floaters) {
    ctx.globalAlpha = Math.max(0, floater.life / floater.max);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;
}

export function drawFrame(ctx, view) {
  const dpr = view.dpr || 1;
  const shake = view.reduce ? 0 : view.shake || 0;
  const sx = shake ? (Math.random() - 0.5) * shake : 0;
  const sy = shake ? (Math.random() - 0.5) * shake : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#071410';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);

  paintGarden(ctx, view.time, view.reduce);

  const pts = view.snake.map((part) => ({
    x: (part.x + 0.5) * UNIT,
    y: (part.y + 0.5) * UNIT,
  }));
  if (view.crash && view.lunge > 0 && pts.length) {
    const tx = (view.crash.x + 0.5) * UNIT;
    const ty = (view.crash.y + 0.5) * UNIT;
    const e = 1 - (1 - Math.min(1, view.lunge)) ** 2;
    pts[0] = {
      x: pts[0].x + (tx - pts[0].x) * e * 0.84,
      y: pts[0].y + (ty - pts[0].y) * e * 0.84,
    };
  }
  const samples = samplePath(pts);
  if (samples.length > 1) paintSnake(ctx, samples, view.time, view.flash || 0, view.reduce);
  paintFruit(ctx, view.food, view.time, view.foodBorn || 0, view.reduce);
  paintBits(ctx, view);
  paintFrame(ctx, view.hurt || 0);

  if (view.hurt > 0) {
    const wash = ctx.createRadialGradient(VIEW / 2, VIEW / 2, VIEW * 0.2, VIEW / 2, VIEW / 2, VIEW * 0.72);
    wash.addColorStop(0, 'rgba(120, 12, 24, 0)');
    wash.addColorStop(1, `rgba(120, 16, 28, ${view.hurt * 0.55})`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, VIEW, VIEW);
  }

  const vignette = ctx.createRadialGradient(VIEW / 2, VIEW / 2, VIEW * 0.35, VIEW / 2, VIEW / 2, VIEW * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW, VIEW);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
