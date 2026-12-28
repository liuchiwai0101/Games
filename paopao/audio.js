let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('paopao-muted') === '1';
} catch {
  muted = false;
}

const STEP = 0.42;
const PLUCK = [392, 0, 493.88, 440, 0, 587.33, 523.25, 0, 440, 392, 0, 329.63, 349.23, 0, 392, 0];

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
  musicGain.gain.value = 0.62;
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
}

function env(ac, time, dur, peak, dest) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.012);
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
  filter.frequency.exponentialRampToValueAtTime(Math.max(160, frequency * 0.4), time + seconds);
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
  voice(ac, time, freq, 0.38, 'triangle', 0.03, musicGain);
  voice(ac, time, freq * 2, 0.14, 'sine', 0.01, musicGain);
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
    localStorage.setItem('paopao-muted', muted ? '1' : '0');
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
    if (kind === 'shoot') {
      voice(ac, time, 520, 0.08, 'sine', 0.05, out, 180);
      burst(ac, time, 0.06, 0.03, 1600, out);
    } else if (kind === 'bounce') {
      voice(ac, time, 280, 0.06, 'triangle', 0.04, out, -40);
    } else if (kind === 'stick') {
      voice(ac, time, 240, 0.08, 'sine', 0.045, out, -30);
    } else if (kind === 'pop') {
      const lift = Math.min(8, combo) * 28;
      voice(ac, time, 620 + lift, 0.1, 'sine', 0.07, out);
      voice(ac, time + 0.05, 820 + lift, 0.14, 'triangle', 0.05, out);
      burst(ac, time, 0.1, 0.05, 1900 + lift, out);
    } else if (kind === 'fall') {
      voice(ac, time, 360, 0.18, 'triangle', 0.05, out, -140);
      burst(ac, time, 0.12, 0.03, 700, out);
    } else if (kind === 'drop') {
      voice(ac, time, 140, 0.28, 'sine', 0.08, out, -40);
      burst(ac, time, 0.16, 0.06, 220, out);
    } else if (kind === 'swap') {
      voice(ac, time, 660, 0.07, 'sine', 0.04, out);
      voice(ac, time + 0.05, 880, 0.08, 'triangle', 0.035, out);
    } else if (kind === 'start') {
      voice(ac, time, 392, 0.1, 'triangle', 0.05, out);
      voice(ac, time + 0.1, 523, 0.16, 'sine', 0.045, out);
    } else if (kind === 'win') {
      [523, 659, 784, 1046].forEach((freq, index) => {
        voice(ac, time + index * 0.11, freq, 0.26, 'triangle', 0.055, out);
      });
    } else if (kind === 'lose') {
      voice(ac, time, 220, 0.28, 'triangle', 0.07, out, -80);
      voice(ac, time + 0.16, 146, 0.36, 'sine', 0.06, out);
    } else if (kind === 'ui') {
      voice(ac, time, 740, 0.05, 'sine', 0.03, out);
    }
  } catch {
    /* audio is optional */
  }
}
