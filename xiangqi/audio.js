let ctx;
let master;
let muted = false;
let bedReady = false;
let noiseBuffer;
let pluckTimer = 0;

try {
  muted = localStorage.getItem('xiangqi-muted') === '1';
} catch {
  muted = false;
}

const SCALE = [294, 330, 370, 392, 440, 494];

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem('xiangqi-muted', muted ? '1' : '0');
  } catch {
    /* ignore */
  }
  if (master) master.gain.value = muted ? 0 : 1;
}

function audio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noise(ac) {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.floor(ac.sampleRate * 0.4);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

function burst(ac, time, freq, dur, peak, q = 0.8) {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(peak, time);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(time);
  src.stop(time + dur + 0.02);
}

function tone(ac, time, freq, dur, peak, type = 'sine') {
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(gain).connect(master);
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

function pluck(ac, time, freq, peak) {
  tone(ac, time, freq, 0.9, peak, 'triangle');
  tone(ac, time, freq * 2, 0.35, peak * 0.25, 'sine');
}

function ensure(ac) {
  if (bedReady) return;
  bedReady = true;
  master = ac.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ac.destination);

  const air = ac.createGain();
  air.gain.value = 0.03;
  air.connect(master);
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  src.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 420;
  src.connect(low).connect(air);
  src.start();

  for (const [freq, level] of [[73.4, 0.035], [110, 0.02], [146.8, 0.012]]) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.value = level;
    osc.connect(gain).connect(master);
    osc.start();
  }

  const tick = () => {
    if (!ctx || muted) return;
    const note = SCALE[Math.floor(Math.random() * SCALE.length)];
    pluck(ctx, ctx.currentTime + 0.02, note, 0.018);
  };
  pluckTimer = window.setInterval(tick, 3200);
}

export function unlock() {
  const ac = audio();
  if (!ac) return null;
  ensure(ac);
  return ac;
}

export function play(name) {
  const ac = unlock();
  if (!ac || muted || !master) return;
  const t = ac.currentTime + 0.01;
  if (name === 'select') {
    tone(ac, t, 740, 0.05, 0.035);
    return;
  }
  if (name === 'illegal') {
    tone(ac, t, 98, 0.09, 0.04, 'triangle');
    return;
  }
  if (name === 'move') {
    burst(ac, t, 240, 0.07, 0.22, 0.6);
    tone(ac, t, 150, 0.08, 0.05, 'triangle');
    return;
  }
  if (name === 'capture') {
    burst(ac, t, 380, 0.09, 0.28, 0.7);
    tone(ac, t, 523, 0.12, 0.05);
    tone(ac, t + 0.06, 784, 0.14, 0.04);
    return;
  }
  if (name === 'check') {
    tone(ac, t, 523, 0.42, 0.06);
    tone(ac, t + 0.03, 659, 0.46, 0.04);
    tone(ac, t + 0.06, 784, 0.5, 0.035);
    return;
  }
  if (name === 'win') {
    [392, 494, 587, 784].forEach((freq, index) => {
      tone(ac, t + index * 0.11, freq, 0.42, 0.06);
    });
    return;
  }
  if (name === 'start') {
    tone(ac, t, 330, 0.18, 0.04);
    tone(ac, t + 0.12, 494, 0.22, 0.045);
  }
}

export function stopBed() {
  if (pluckTimer) window.clearInterval(pluckTimer);
  pluckTimer = 0;
}
