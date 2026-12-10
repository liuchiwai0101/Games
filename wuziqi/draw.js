export const VIEW = 760;
const PAD = 62;
const SIZE = 15;

const motes = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 97 + 23) % VIEW,
  y: (i * 53 + 11) % VIEW,
  r: i % 5 === 0 ? 1.7 : 1,
  s: 0.35 + (i % 6) * 0.12,
  a: 0.05 + (i % 4) * 0.025,
}));

let wood = null;

export function metrics() {
  const step = (VIEW - PAD * 2) / (SIZE - 1);
  return { pad: PAD, step, r: step * 0.445 };
}

export function pointOf(index) {
  const { pad, step, r } = metrics();
  const x = index % SIZE;
  const y = Math.floor(index / SIZE);
  return { x: pad + x * step, y: pad + y * step, step, r };
}

export function indexAt(px, py) {
  const { pad, step } = metrics();
  const x = Math.round((px - pad) / step);
  const y = Math.round((py - pad) / step);
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return -1;
  const cx = pad + x * step;
  const cy = pad + y * step;
  if ((px - cx) ** 2 + (py - cy) ** 2 > (step * 0.5) ** 2) return -1;
  return y * SIZE + x;
}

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

function ensureWood() {
  if (wood) return wood;
  wood = document.createElement('canvas');
  wood.width = VIEW;
  wood.height = VIEW;
  const g = wood.getContext('2d');
  const rand = mulberry32(0x51a7c3);

  const base = g.createLinearGradient(0, 0, 0, VIEW);
  base.addColorStop(0, '#f3d7a2');
  base.addColorStop(0.45, '#e4bc74');
  base.addColorStop(1, '#c99545');
  g.fillStyle = base;
  g.fillRect(0, 0, VIEW, VIEW);

  const wash = g.createLinearGradient(0, 0, VIEW, 0);
  wash.addColorStop(0, 'rgba(255, 236, 196, 0.28)');
  wash.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  wash.addColorStop(1, 'rgba(120, 64, 24, 0.12)');
  g.fillStyle = wash;
  g.fillRect(0, 0, VIEW, VIEW);

  for (let y = 0; y < VIEW; y += 2) {
    const wave = Math.sin(y * 0.085 + Math.sin(y * 0.013) * 2.4);
    g.globalAlpha = 0.035 + (wave * 0.5 + 0.5) * 0.07;
    g.fillStyle = wave > 0.35 ? '#9a6230' : '#f8e6c2';
    const shift = Math.sin(y * 0.02) * 10;
    g.fillRect(shift, y, VIEW, 1);
  }

  for (let i = 0; i < 18; i += 1) {
    const y = 24 + rand() * (VIEW - 48);
    g.globalAlpha = 0.05 + rand() * 0.06;
    g.fillStyle = rand() > 0.5 ? '#a86a32' : '#f4ddb0';
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= VIEW; x += 48) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 7);
    g.lineTo(VIEW, y + 3 + rand() * 5);
    g.lineTo(0, y + 2);
    g.fill();
  }

  g.globalAlpha = 1;
  for (let i = 0; i < 1400; i += 1) {
    g.globalAlpha = 0.03 + rand() * 0.06;
    g.fillStyle = rand() > 0.55 ? '#fff4df' : '#7a4c22';
    g.fillRect(rand() * VIEW, rand() * VIEW, 1 + rand() * 2.4, 1);
  }

  const vignette = g.createRadialGradient(VIEW / 2, VIEW * 0.46, VIEW * 0.18, VIEW / 2, VIEW / 2, VIEW * 0.72);
  vignette.addColorStop(0, 'rgba(255, 236, 200, 0.08)');
  vignette.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(92, 48, 16, 0.28)');
  g.globalAlpha = 1;
  g.fillStyle = vignette;
  g.fillRect(0, 0, VIEW, VIEW);
  return wood;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

function stone(ctx, x, y, r, side, t, now, ghost) {
  const ease = ghost ? 1 : easeOutBack(Math.min(1, Math.max(0, t)));
  const drop = ghost ? 0 : (1 - ease) * -r * 1.45;
  const popped = ghost ? 0.94 : Math.min(1.07, Math.max(0.7, 0.7 + 0.3 * ease));
  let sx = 1;
  let sy = 1;
  if (!ghost && t > 0.8 && t < 1) {
    const u = (t - 0.8) / 0.2;
    sy = 1 - Math.sin(u * Math.PI) * 0.07;
    sx = 1 + Math.sin(u * Math.PI) * 0.045;
  }
  if (!ghost) {
    const land = Math.min(1, Math.max(0, t));
    ctx.save();
    ctx.translate(x + 1.2, y + r * 0.78);
    ctx.scale(1, 0.32);
    ctx.fillStyle = `rgba(48, 28, 12, ${0.34 * land})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y + drop);
  ctx.scale(sx * popped, sy * popped);
  const body = ctx.createRadialGradient(-r * 0.34, -r * 0.38, r * 0.08, r * 0.1, r * 0.12, r);
  if (side === 1) {
    body.addColorStop(0, '#7a8086');
    body.addColorStop(0.42, '#2c3136');
    body.addColorStop(1, '#050607');
  } else {
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.48, '#f6f2ea');
    body.addColorStop(1, '#c4bdae');
  }
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = side === 1 ? 'rgba(255,255,255,0.18)' : 'rgba(110, 100, 84, 0.55)';
  ctx.lineWidth = side === 1 ? 1.1 : 1.35;
  ctx.stroke();
  const hx = -r * 0.3 + Math.sin(now / 1100 + x * 0.01) * r * 0.05;
  ctx.fillStyle = side === 1 ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.ellipse(hx, -r * 0.34, r * 0.26, r * 0.15, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = side === 1 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(hx + r * 0.22, -r * 0.12, r * 0.08, r * 0.05, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLabels(ctx) {
  const { pad, step } = metrics();
  ctx.save();
  ctx.font = '600 13px Outfit, "Noto Sans TC", sans-serif';
  ctx.fillStyle = 'rgba(88, 52, 24, 0.78)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < SIZE; i += 1) {
    const x = pad + i * step;
    const y = pad + i * step;
    const n = String(i + 1);
    ctx.fillText(n, x, pad * 0.44);
    ctx.fillText(n, x, VIEW - pad * 0.44);
    ctx.fillText(n, pad * 0.44, y);
    ctx.fillText(n, VIEW - pad * 0.44, y);
  }
  ctx.restore();
}

function drawGrid(ctx) {
  const { pad, step } = metrics();
  const end = pad + (SIZE - 1) * step;
  ctx.save();
  ctx.strokeStyle = 'rgba(58, 32, 16, 0.9)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  for (let i = 0; i < SIZE; i += 1) {
    const p = pad + i * step;
    ctx.moveTo(pad, p);
    ctx.lineTo(end, p);
    ctx.moveTo(p, pad);
    ctx.lineTo(p, end);
  }
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad, pad, end - pad, end - pad);
  ctx.fillStyle = '#3a2414';
  for (const sy of [3, 7, 11]) {
    for (const sx of [3, 7, 11]) {
      ctx.beginPath();
      ctx.arc(pad + sx * step, pad + sy * step, 4.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function lineEnds(line) {
  let min = line[0];
  let max = line[0];
  for (const index of line) {
    if (index < min) min = index;
    if (index > max) max = index;
  }
  return [pointOf(min), pointOf(max)];
}

function drawWin(ctx, winLines, trim) {
  if (!winLines.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const line of winLines) {
    const [a, b] = lineEnds(line);
    const x = a.x + (b.x - a.x) * trim;
    const y = a.y + (b.y - a.y) * trim;
    ctx.strokeStyle = 'rgba(214, 64, 52, 0.28)';
    ctx.lineWidth = a.r * 0.72;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.strokeStyle = '#e24b42';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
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
    ctx.fillStyle = '#fff6e4';
    ctx.beginPath();
    ctx.arc(mote.x, y, mote.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawBoard(ctx, view) {
  const { cells, last, ghost, cursor, showCursor, turn, allowGhost, anims, now, winLines, winAt, fx } = view;
  const reduce = fx.reduce;
  ensureWood();
  ctx.clearRect(0, 0, VIEW, VIEW);
  ctx.save();
  if (fx.shake && !reduce) {
    ctx.translate(Math.sin(now * 0.055) * fx.shake, Math.cos(now * 0.07) * fx.shake);
  }
  ctx.drawImage(wood, 0, 0, VIEW, VIEW);

  if (!reduce) {
    const lx = VIEW * (0.46 + Math.sin(now / 4200) * 0.07);
    const ly = VIEW * (0.38 + Math.cos(now / 5100) * 0.04);
    const light = ctx.createRadialGradient(lx, ly, 16, lx, ly, VIEW * 0.58);
    light.addColorStop(0, 'rgba(255, 246, 220, 0.2)');
    light.addColorStop(1, 'rgba(255, 246, 220, 0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, VIEW, VIEW);
  }

  drawGrid(ctx);
  drawLabels(ctx);

  const winT = !winAt ? 0 : reduce ? 1 : Math.min(1, (now - winAt) / 560);
  const trim = 1 - (1 - winT) ** 3;
  drawWin(ctx, winLines, trim);

  const winning = new Set(winLines.flat());
  const pulse = !reduce && winAt ? 1 + Math.sin((now - winAt) / 150) * 0.028 : 1;
  for (let index = 0; index < cells.length; index += 1) {
    const side = cells[index];
    if (!side) continue;
    const p = pointOf(index);
    const born = anims.get(index);
    const t = reduce || !born ? 1 : Math.min(1, (now - born) / 280);
    const radius = p.r * (winning.has(index) ? pulse : 1);
    stone(ctx, p.x, p.y, radius, side, t, now, false);
    if (winning.has(index)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 75, 66, 0.95)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius + 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (last >= 0 && cells[last]) {
    const p = pointOf(last);
    const born = anims.get(last);
    const t = reduce || !born ? 1 : Math.min(1, (now - born) / 280);
    ctx.save();
    ctx.strokeStyle = '#e24b42';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 3.4 + (1 - t) * 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (allowGhost && ghost >= 0 && !cells[ghost]) {
    const p = pointOf(ghost);
    ctx.save();
    ctx.globalAlpha = 0.5;
    stone(ctx, p.x, p.y, p.r, turn, 1, now, true);
    ctx.restore();
  }

  if (showCursor && cursor >= 0) {
    const p = pointOf(cursor);
    const ring = p.r + 7 + (reduce ? 0 : Math.sin(now / 220) * 1.4);
    ctx.save();
    ctx.strokeStyle = 'rgba(122, 78, 28, 0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ring, 0, Math.PI * 2);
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
    ctx.font = '400 36px "ZCOOL XiaoWei", "Songti TC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(255, 246, 232, 0.92)';
    ctx.strokeText(item.text, 0, 0);
    ctx.fillText(item.text, 0, 0);
    ctx.restore();
  }

  drawMotes(ctx, now, reduce);
  ctx.restore();
}
