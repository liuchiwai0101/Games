let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('feixing-muted') === '1';
} catch {
  muted = false;
}

const STEP = 0.38;
const PLUCK = [262, 0, 330, 392, 0, 330, 294, 0, 262, 0, 349, 330, 0, 294, 262, 0];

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
  master.gain.value = muted ? 0 : 1;
  master.connect(ac.destination);
  musicGain = ac.createGain();
  musicGain.gain.value = 0.8;
  musicGain.connect(master);

  const pad = ac.createBufferSource();
  pad.buffer = noise(ac, 2);
  pad.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 380;
  const padGain = ac.createGain();
  padGain.gain.value = 0.03;
  pad.connect(low).connect(padGain).connect(musicGain);
  pad.start();

  for (const [freq, level] of [[98, 0.016], [147, 0.01], [196, 0.006]]) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.value = level;
    osc.connect(gain).connect(musicGain);
    osc.start();
  }
}

function env(ac, time, dur, peak, dest) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  gain.connect(dest);
  return gain;
}

function burst(ac, time, seconds, peak, frequency, type, dest) {
  const source = ac.createBufferSource();
  source.buffer = noise(ac, 1);
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(Math.max(80, frequency), time);
  source.connect(filter).connect(env(ac, time, seconds, peak, dest));
  source.start(time);
  source.stop(time + seconds + 0.02);
}

function voice(ac, time, freq, dur, type, peak, dest, slide = 0) {
  const osc = ac.createOscillator();
  osc.type = type;
  const start = Math.max(40, freq);
  osc.frequency.setValueAtTime(start, time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, start + slide), time + dur);
  osc.connect(env(ac, time, dur, peak, dest));
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

function pluck(ac, time, freq) {
  voice(ac, time, freq, 0.36, 'triangle', 0.024, musicGain, -freq * 0.03);
  voice(ac, time, freq * 2, 0.14, 'sine', 0.008, musicGain);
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
    localStorage.setItem('feixing-muted', muted ? '1' : '0');
  } catch {
    /* ignore private-mode storage */
  }
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
  if (muted) stopBed();
  else if (ctx) startBed();
}

export function unlock() {
  const ac = audio();
  if (!ac) return;
  ensure(ac);
  if (!muted) startBed();
}

export function play(kind) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    const wobble = 0.96 + Math.random() * 0.08;
    if (kind === 'dice') {
      burst(ac, time, 0.08, 0.16, 900 * wobble, 'bandpass', out);
      burst(ac, time + 0.07, 0.07, 0.12, 640, 'lowpass', out);
      voice(ac, time + 0.12, 220 * wobble, 0.08, 'triangle', 0.06, out, -40);
    } else if (kind === 'takeoff') {
      voice(ac, time, 180, 0.22, 'sawtooth', 0.04, out, 220);
      burst(ac, time, 0.18, 0.08, 1200, 'highpass', out);
    } else if (kind === 'hop') {
      voice(ac, time, 420 * wobble, 0.07, 'triangle', 0.05, out, 40);
    } else if (kind === 'jump') {
      voice(ac, time, 520, 0.12, 'sine', 0.06, out, 180);
      voice(ac, time + 0.08, 740, 0.1, 'triangle', 0.04, out);
    } else if (kind === 'fly') {
      voice(ac, time, 240, 0.34, 'sawtooth', 0.035, out, 280);
      burst(ac, time, 0.28, 0.07, 1600, 'bandpass', out);
    } else if (kind === 'hit') {
      burst(ac, time, 0.12, 0.18, 280, 'lowpass', out);
      voice(ac, time, 140, 0.16, 'square', 0.04, out, -50);
    } else if (kind === 'home') {
      voice(ac, time, 523, 0.16, 'triangle', 0.06, out);
      voice(ac, time + 0.1, 784, 0.18, 'sine', 0.04, out);
    } else if (kind === 'win') {
      [392, 494, 587, 784].forEach((freq, index) => {
        voice(ac, time + index * 0.12, freq, 0.32, 'triangle', 0.07, out);
      });
    } else if (kind === 'deny') {
      voice(ac, time, 110, 0.09, 'sine', 0.06, out, -20);
    } else if (kind === 'ui') {
      voice(ac, time, 660, 0.06, 'sine', 0.035, out);
      voice(ac, time + 0.04, 880, 0.07, 'triangle', 0.025, out);
    }
  } catch {
    /* audio is optional */
  }
}
