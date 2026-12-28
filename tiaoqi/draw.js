import { HOLES, HOLE_COUNT, NEIGHBORS, targetOf } from './game.js';

export const VIEW = 760;

const PAD = 58;
const motes = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 89 + 31) % VIEW,
  y: (i * 61 + 17) % VIEW,
  r: i % 5 === 0 ? 1.6 : 1,
  s: 0.32 + (i % 6) * 0.11,
  a: 0.045 + (i % 4) * 0.022,
}));

let lacquer = null;
let layout = null;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function metrics() {
  if (layout) return layout;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const hole of HOLES) {
    if (hole.x < minX) minX = hole.x;
    if (hole.x > maxX) maxX = hole.x;
    if (hole.y < minY) minY = hole.y;
    if (hole.y > maxY) maxY = hole.y;
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const step = Math.min((VIEW - PAD * 2) / spanX, (VIEW - PAD * 2) / spanY);
  const ox = VIEW / 2 - ((minX + maxX) / 2) * step;
  const oy = VIEW / 2 - ((minY + maxY) / 2) * step;
  layout = { step, ox, oy, r: step * 0.34 };
  return layout;
}

export function pointOf(id) {
  const { step, ox, oy, r } = metrics();
  const hole = HOLES[id];
  return { x: ox + hole.x * step, y: oy + hole.y * step, r, step };
}

export function indexAt(px, py) {
  const { r } = metrics();
  let best = -1;
  let bestD = (r * 1.55) ** 2;
  for (let id = 0; id < HOLE_COUNT; id += 1) {
    const p = pointOf(id);
    const d = (px - p.x) ** 2 + (py - p.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

function ensureLacquer() {
  if (lacquer) return lacquer;
  lacquer = document.createElement('canvas');
  lacquer.width = VIEW;
  lacquer.height = VIEW;
  const g = lacquer.getContext('2d');
  const rand = mulberry32(0x71c0a2);

  const base = g.createRadialGradient(VIEW * 0.48, VIEW * 0.4, 40, VIEW * 0.5, VIEW * 0.52, VIEW * 0.72);
  base.addColorStop(0, '#6a2a22');
  base.addColorStop(0.45, '#3d1614');
  base.addColorStop(1, '#1a0c0c');
  g.fillStyle = base;
  g.fillRect(0, 0, VIEW, VIEW);

  for (let i = 0; i < 90; i += 1) {
    g.globalAlpha = 0.035 + rand() * 0.05;
    g.strokeStyle = rand() > 0.5 ? '#c45a3a' : '#2a1010';
    g.lineWidth = 1 + rand() * 2;
    g.beginPath();
    const y = rand() * VIEW;
    g.moveTo(0, y);
    for (let x = 0; x <= VIEW; x += 36) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 8);
    g.stroke();
  }

  g.globalAlpha = 1;
  for (let i = 0; i < 1600; i += 1) {
    g.globalAlpha = 0.025 + rand() * 0.05;
    g.fillStyle = rand() > 0.55 ? '#f0c8a0' : '#140808';
    g.fillRect(rand() * VIEW, rand() * VIEW, 1 + rand() * 2.2, 1);
  }

  const vignette = g.createRadialGradient(VIEW / 2, VIEW * 0.46, VIEW * 0.16, VIEW / 2, VIEW / 2, VIEW * 0.74);
  vignette.addColorStop(0, 'rgba(255, 214, 170, 0.08)');
  vignette.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(12, 4, 4, 0.55)');
  g.globalAlpha = 1;
  g.fillStyle = vignette;
  g.fillRect(0, 0, VIEW, VIEW);
  return lacquer;
}

function starPath(ctx) {
  const ids = [0, 9, 22, 64, 110, 114, 120, 111, 98, 56, 10, 6];
  const cx = VIEW / 2;
  const cy = VIEW / 2;
  const { r } = metrics();
  ctx.beginPath();
  ids.forEach((id, i) => {
    const p = pointOf(id);
    const dx = p.x - cx;
    const dy = p.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const x = p.x + (dx / len) * r * 1.55;
    const y = p.y + (dy / len) * r * 1.55;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function drawStarPlate(ctx) {
  const { r } = metrics();
  ctx.save();
  starPath(ctx);
  ctx.lineJoin = 'round';
  ctx.lineWidth = r * 2.4;
  ctx.strokeStyle = 'rgba(18, 8, 8, 0.55)';
  ctx.stroke();
  ctx.fillStyle = 'rgba(92, 38, 28, 0.28)';
  ctx.fill();

  ctx.save();
  starPath(ctx);
  ctx.clip();
  const shine = ctx.createLinearGradient(0, 80, VIEW, VIEW - 40);
  shine.addColorStop(0, 'rgba(255, 220, 180, 0.1)');
  shine.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  shine.addColorStop(1, 'rgba(40, 10, 8, 0.18)');
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, VIEW, VIEW);
  ctx.restore();

  starPath(ctx);
  ctx.strokeStyle = 'rgba(214, 168, 92, 0.55)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  starPath(ctx);
  ctx.strokeStyle = 'rgba(255, 230, 180, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawLinks(ctx) {
  ctx.save();
  ctx.strokeStyle = 'rgba(214, 168, 92, 0.16)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  for (let id = 0; id < HOLE_COUNT; id += 1) {
    const a = pointOf(id);
    for (const n of NEIGHBORS[id]) {
      if (n < id) continue;
      const b = pointOf(n);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawCamps(ctx) {
  const paint = (ids, color) => {
    ctx.save();
    ctx.fillStyle = color;
    for (const id of ids) {
      const p = pointOf(id);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 1.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  paint(targetOf(2), 'rgba(196, 64, 52, 0.1)');
  paint(targetOf(1), 'rgba(46, 150, 122, 0.1)');
}

function drawHoles(ctx) {
  for (let id = 0; id < HOLE_COUNT; id += 1) {
    const p = pointOf(id);
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y + 1.2, p.r * 0.92, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 4, 4, 0.55)';
    ctx.fill();
    const well = ctx.createRadialGradient(p.x - p.r * 0.2, p.y - p.r * 0.25, p.r * 0.1, p.x, p.y, p.r * 0.95);
    well.addColorStop(0, '#3a2218');
    well.addColorStop(0.55, '#1a0e0c');
    well.addColorStop(1, '#0a0606');
    ctx.fillStyle = well;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214, 168, 92, 0.42)';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.restore();
  }
}

function marble(ctx, x, y, r, side, t, now, ghost) {
  const ease = ghost ? 1 : 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
  const drop = ghost ? 0 : (1 - ease) * -r * 1.2;
  const scale = ghost ? 0.96 : 0.78 + 0.22 * ease;
  if (!ghost) {
    ctx.save();
    ctx.translate(x + 1.1, y + r * 0.72);
    ctx.scale(1, 0.34);
    ctx.fillStyle = `rgba(10, 4, 4, ${0.42 * ease})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y + drop);
  ctx.scale(scale, scale);
  const body = ctx.createRadialGradient(-r * 0.34, -r * 0.38, r * 0.08, r * 0.08, r * 0.12, r);
  if (side === 1) {
    body.addColorStop(0, '#ffb0a4');
    body.addColorStop(0.28, '#e24a3c');
    body.addColorStop(0.7, '#9a1e1c');
    body.addColorStop(1, '#4a0c0c');
  } else {
    body.addColorStop(0, '#c8ffe8');
    body.addColorStop(0.28, '#3dbe96');
    body.addColorStop(0.7, '#14785c');
    body.addColorStop(1, '#06382c');
  }
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = side === 1 ? 'rgba(255, 210, 190, 0.35)' : 'rgba(190, 255, 230, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const hx = -r * 0.28 + Math.sin(now / 1200 + x * 0.01) * r * 0.04;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(hx, -r * 0.34, r * 0.28, r * 0.16, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(hx + r * 0.24, -r * 0.1, r * 0.08, r * 0.05, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMotes(ctx, now, reduce) {
  ctx.save();
  for (const mote of motes) {
    let y = mote.y;
    if (!reduce) {
      y = mote.y - now * mote.s * 0.012;
      const span = VIEW + 24;
      y = ((y % span) + span) % span - 12;
    }
    ctx.globalAlpha = mote.a;
    ctx.fillStyle = '#ffe6c8';
    ctx.beginPath();
    ctx.arc(mote.x, y, mote.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMarks(ctx, ids, color, radius, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (const id of ids) {
    const p = pointOf(id);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBoard(ctx, view) {
  const {
    cells, selected, hover, cursor, showCursor, steps, hops, trail, last,
    anim, now, fx, winner,
  } = view;
  const reduce = fx.reduce;
  ensureLacquer();
  ctx.clearRect(0, 0, VIEW, VIEW);
  ctx.save();
  if (fx.shake && !reduce) {
    ctx.translate(Math.sin(now * 0.055) * fx.shake, Math.cos(now * 0.07) * fx.shake);
  }
  ctx.drawImage(lacquer, 0, 0, VIEW, VIEW);

  if (!reduce) {
    const lx = VIEW * (0.46 + Math.sin(now / 4200) * 0.07);
    const ly = VIEW * (0.38 + Math.cos(now / 5100) * 0.04);
    const light = ctx.createRadialGradient(lx, ly, 16, lx, ly, VIEW * 0.58);
    light.addColorStop(0, 'rgba(255, 226, 186, 0.16)');
    light.addColorStop(1, 'rgba(255, 226, 186, 0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, VIEW, VIEW);
  }

  drawStarPlate(ctx);
  drawCamps(ctx);
  drawLinks(ctx);
  drawHoles(ctx);

  if (trail && trail.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(244, 214, 140, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    trail.forEach((id, i) => {
      const p = pointOf(id);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  const hide = anim ? new Set([anim.from, anim.to]) : new Set();
  if (anim && anim.path) {
    for (const id of anim.path) hide.add(id);
    hide.delete(anim.path[anim.path.length - 1]);
    if (anim.t < 1) hide.add(anim.path[anim.path.length - 1]);
  }

  for (let id = 0; id < HOLE_COUNT; id += 1) {
    const side = cells[id];
    if (!side || hide.has(id)) continue;
    const p = pointOf(id);
    const homeGlow = winner && targetOf(winner).includes(id) && side === winner;
    marble(ctx, p.x, p.y, p.r * (homeGlow && !reduce ? 1 + Math.sin(now / 160) * 0.03 : 1), side, 1, now, false);
    if (homeGlow) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 214, 140, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 3.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (anim && anim.path && anim.path.length > 1) {
    const path = anim.path;
    const segs = path.length - 1;
    const u = Math.min(1, Math.max(0, anim.t || 0)) * segs;
    const i = Math.min(segs - 1, Math.max(0, Math.floor(u)));
    const local = u - i;
    const a = pointOf(path[i]);
    const b = pointOf(path[i + 1]);
    const hop = anim.hop;
    const x = a.x + (b.x - a.x) * local;
    const y = a.y + (b.y - a.y) * local - (hop ? Math.sin(local * Math.PI) * a.r * 1.35 : Math.sin(local * Math.PI) * a.r * 0.25);
    marble(ctx, x, y, a.r, anim.side, 1, now, false);
  }

  if (selected >= 0) {
    const p = pointOf(selected);
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 214, 140, 0.95)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 5 + (reduce ? 0 : Math.sin(now / 220) * 1.2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (steps && steps.length) {
    for (const id of steps) {
      const p = pointOf(id);
      ctx.save();
      ctx.fillStyle = 'rgba(244, 214, 140, 0.88)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  if (hops && hops.length) drawMarks(ctx, hops, 'rgba(120, 220, 186, 0.9)', metrics().r * 0.72, 2);

  if (last && last.to >= 0 && cells[last.to] && !anim) {
    const p = pointOf(last.to);
    ctx.save();
    ctx.strokeStyle = last.side === 1 ? 'rgba(226, 75, 66, 0.95)' : 'rgba(80, 210, 170, 0.95)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 3.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (hover >= 0 && hover !== selected) {
    const p = pointOf(hover);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 236, 200, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (showCursor && cursor >= 0) {
    const p = pointOf(cursor);
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 214, 140, 0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const flash of fx.flashes) {
    const alpha = Math.max(0, flash.life / flash.max);
    ctx.save();
    ctx.globalAlpha = alpha * 0.7;
    const glow = ctx.createRadialGradient(flash.x, flash.y, 2, flash.x, flash.y, flash.radius);
    glow.addColorStop(0, 'rgba(255, 248, 230, 0.9)');
    glow.addColorStop(1, 'rgba(255, 248, 230, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(flash.x, flash.y, flash.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const ripple of fx.ripples) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ripple.life / ripple.max);
    ctx.strokeStyle = ripple.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const bit of fx.particles) {
    const alpha = Math.max(0, bit.life / bit.max);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(bit.x, bit.y);
    ctx.rotate(bit.rot);
    ctx.fillStyle = bit.color;
    if (bit.kind === 'spark') {
      ctx.beginPath();
      ctx.arc(0, 0, bit.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-bit.size, -bit.size * 0.4, bit.size * 2, bit.size * 0.8);
    }
    ctx.restore();
  }

  for (const item of fx.floaters) {
    const t = Math.max(0, item.life / item.max);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 1.4);
    ctx.translate(item.x, item.y - (1 - t) * 42);
    ctx.fillStyle = item.color;
    ctx.font = '400 34px "ZCOOL XiaoWei", "Songti TC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(40, 12, 10, 0.72)';
    ctx.strokeText(item.text, 0, 0);
    ctx.fillText(item.text, 0, 0);
    ctx.restore();
  }

  drawMotes(ctx, now, reduce);
  ctx.restore();
}
