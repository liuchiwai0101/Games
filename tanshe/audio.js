let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('tanshe-muted') === '1';
} catch {
  muted = false;
}

const STEP = 0.46;
const KOTO = [392, 0, 329.63, 493.88, 0, 440, 392, 0, 293.66, 329.63, 0, 392, 493.88, 0, 440, 329.63];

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
  musicGain.gain.value = 0.85;
  musicGain.connect(master);

  const wind = ac.createBufferSource();
  wind.buffer = noise(ac, 2);
  wind.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 420;
  const windGain = ac.createGain();
  windGain.gain.value = 0.035;
  wind.connect(low).connect(windGain).connect(musicGain);
  wind.start();

  for (const [freq, level] of [[98, 0.03], [146.83, 0.018], [196, 0.012]]) {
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
  osc.frequency.setValueAtTime(Math.max(40, freq), time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), time + dur);
  osc.connect(env(ac, time, dur, peak, dest));
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

function pluck(ac, time, freq) {
  voice(ac, time, freq, 0.42, 'triangle', 0.04, musicGain);
  voice(ac, time, freq * 2, 0.16, 'sine', 0.016, musicGain);
  burst(ac, time, 0.05, 0.02, freq * 2.4, 'bandpass', musicGain);
}

function scheduleLoop() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + 0.05;
  for (let i = 0; i < KOTO.length; i += 1) {
    if (KOTO[i]) pluck(ac, start + i * STEP, KOTO[i]);
  }
  bedTimer = window.setTimeout(scheduleLoop, KOTO.length * STEP * 1000 - 80);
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
    localStorage.setItem('tanshe-muted', muted ? '1' : '0');
  } catch {
    /* private mode */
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

export function play(kind, score = 0) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    if (kind === 'eat') {
      const note = 523 * 2 ** (Math.min(score, 14) / 14);
      voice(ac, time, note, 0.12, 'sine', 0.07, out);
      voice(ac, time + 0.07, note * 1.25, 0.16, 'sine', 0.05, out);
      burst(ac, time, 0.08, 0.04, 2400, 'highpass', out);
    } else if (kind === 'record') {
      voice(ac, time, 392, 0.12, 'triangle', 0.06, out);
      voice(ac, time + 0.1, 493.88, 0.12, 'triangle', 0.06, out);
      voice(ac, time + 0.2, 587.33, 0.14, 'triangle', 0.06, out);
      voice(ac, time + 0.3, 783.99, 0.28, 'sine', 0.06, out);
    } else if (kind === 'start') {
      voice(ac, time, 329.63, 0.1, 'triangle', 0.05, out);
      voice(ac, time + 0.08, 392, 0.12, 'triangle', 0.05, out);
      voice(ac, time + 0.16, 523.25, 0.2, 'sine', 0.05, out);
    } else if (kind === 'pause') {
      voice(ac, time, 311, 0.12, 'sine', 0.04, out);
    } else if (kind === 'wall') {
      burst(ac, time, 0.14, 0.16, 180, 'lowpass', out);
      burst(ac, time, 0.08, 0.08, 1400, 'highpass', out);
      voice(ac, time, 196, 0.28, 'sine', 0.08, out, -80);
    } else if (kind === 'bite') {
      burst(ac, time, 0.2, 0.14, 140, 'lowpass', out);
      voice(ac, time, 174, 0.34, 'triangle', 0.07, out, -60);
      voice(ac, time + 0.12, 110, 0.4, 'sine', 0.06, out);
    }
  } catch {
    /* audio is optional */
  }
}
