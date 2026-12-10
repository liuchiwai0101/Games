let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('lianlian-muted') === '1';
} catch {
  muted = false;
}

const STEP = 0.46;
const PLUCK = [523.25, 0, 659.25, 587.33, 0, 783.99, 659.25, 0, 587.33, 523.25, 0, 440, 392, 0, 523.25, 0];

export function isMuted() {
  return muted;
}

function audio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noise(ac, seconds) {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.floor(ac.sampleRate * seconds);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

function ensure(ac) {
  if (master) return;
  master = ac.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ac.destination);
  musicGain = ac.createGain();
  musicGain.gain.value = 0.7;
  musicGain.connect(master);

  const pad = ac.createBufferSource();
  pad.buffer = noise(ac, 2);
  pad.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 420;
  const padGain = ac.createGain();
  padGain.gain.value = 0.035;
  pad.connect(low).connect(padGain).connect(musicGain);
  pad.start();
}

function env(ac, time, dur, peak, dest) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  gain.connect(dest);
  return gain;
}

function burst(ac, time, seconds, peak, frequency, dest) {
  const source = ac.createBufferSource();
  source.buffer = noise(ac, 1);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(frequency, time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(180, frequency * 0.45), time + seconds);
  source.connect(filter).connect(env(ac, time, seconds, peak, dest));
  source.start(time);
  source.stop(time + seconds + 0.02);
}

function voice(ac, time, freq, dur, type, peak, dest, slide = 0) {
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(40, freq), time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), time + dur);
  osc.connect(env(ac, time, dur, peak, dest));
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

function pluck(ac, time, freq) {
  voice(ac, time, freq, 0.42, 'triangle', 0.035, musicGain);
  voice(ac, time, freq * 2, 0.16, 'sine', 0.012, musicGain);
}

function scheduleLoop() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + 0.05;
  for (let i = 0; i < PLUCK.length; i += 1) {
    if (PLUCK[i]) pluck(ac, start + i * STEP, PLUCK[i]);
  }
  bedTimer = window.setTimeout(scheduleLoop, PLUCK.length * STEP * 1000 - 80);
}

function startBed() {
  const ac = audio();
  if (!ac || muted || bedOn) return;
  ensure(ac);
  bedOn = true;
  scheduleLoop();
}

function stopBed() {
  bedOn = false;
  window.clearTimeout(bedTimer);
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem('lianlian-muted', muted ? '1' : '0');
  } catch {
    /* private mode */
  }
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.04);
  if (muted) stopBed();
  else if (ctx) startBed();
}

export function unlock() {
  const ac = audio();
  if (!ac) return;
  ensure(ac);
  if (!muted) startBed();
}

export function play(kind, combo = 1) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    if (kind === 'select') {
      voice(ac, time, 784, 0.07, 'sine', 0.05, out);
    } else if (kind === 'match') {
      const lift = Math.min(6, combo) * 30;
      voice(ac, time, 523 + lift, 0.12, 'sine', 0.07, out);
      voice(ac, time + 0.07, 659 + lift, 0.14, 'triangle', 0.06, out);
      voice(ac, time + 0.14, 784 + lift, 0.22, 'sine', 0.055, out);
      burst(ac, time + 0.05, 0.12, 0.04, 1800 + lift, out);
    } else if (kind === 'miss') {
      voice(ac, time, 196, 0.14, 'triangle', 0.05, out, -50);
      burst(ac, time, 0.08, 0.04, 240, out);
    } else if (kind === 'hint') {
      voice(ac, time, 880, 0.16, 'sine', 0.045, out);
      voice(ac, time + 0.08, 1174, 0.18, 'triangle', 0.03, out);
    } else if (kind === 'shuffle') {
      burst(ac, time, 0.28, 0.06, 900, out);
      voice(ac, time, 440, 0.18, 'triangle', 0.04, out, 180);
    } else if (kind === 'start') {
      voice(ac, time, 523, 0.12, 'sine', 0.05, out);
      voice(ac, time + 0.1, 784, 0.2, 'triangle', 0.045, out);
    } else if (kind === 'win') {
      [523, 659, 784, 1046].forEach((freq, index) => {
        voice(ac, time + index * 0.12, freq, 0.28, 'triangle', 0.06, out);
      });
      burst(ac, time + 0.36, 0.24, 0.05, 2000, out);
    }
  } catch {
    /* audio is optional */
  }
}
