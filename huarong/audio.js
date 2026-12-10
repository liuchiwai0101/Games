let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;
let step = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('huarong-muted') === '1';
} catch {
  muted = false;
}

const SCALE = [196, 220, 247, 294, 330, 294, 247, 220];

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
  master.gain.value = muted ? 0 : 0.85;
  master.connect(ac.destination);
  musicGain = ac.createGain();
  musicGain.gain.value = 1;
  musicGain.connect(master);

  const wind = ac.createBufferSource();
  wind.buffer = noise(ac, 2);
  wind.loop = true;
  const air = ac.createBiquadFilter();
  air.type = 'lowpass';
  air.frequency.value = 480;
  const windGain = ac.createGain();
  windGain.gain.value = 0.012;
  wind.connect(air).connect(windGain).connect(musicGain);
  wind.start();

  for (const [freq, level] of [[110, 0.018], [164.8, 0.01], [220, 0.007]]) {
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
  filter.frequency.setValueAtTime(Math.max(40, frequency), time);
  if (type === 'bandpass') {
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * 0.45), time + seconds);
  }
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

function schedule() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  const time = ac.currentTime + 0.05;
  const freq = SCALE[step % SCALE.length];
  step += 1;
  voice(ac, time, freq, 1.35, 'triangle', 0.022, musicGain);
  voice(ac, time, freq * 2, 0.7, 'sine', 0.008, musicGain);
  if (step % 4 === 0) voice(ac, time, freq / 2, 1.6, 'sine', 0.03, musicGain);
  bedTimer = window.setTimeout(schedule, 1680);
}

function startBed() {
  const ac = audio();
  if (!ac || muted || bedOn) return;
  ensure(ac);
  bedOn = true;
  schedule();
}

function stopBed() {
  bedOn = false;
  window.clearTimeout(bedTimer);
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem('huarong-muted', muted ? '1' : '0');
  } catch {
    /* ignore private-mode storage */
  }
  const ac = audio();
  if (ac) ensure(ac);
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.04);
  if (muted) stopBed();
  else startBed();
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
    if (kind === 'slide') {
      burst(ac, time, 0.11, 0.14, 640, 'bandpass', out);
      burst(ac, time, 0.07, 0.1, 220, 'lowpass', out);
      voice(ac, time, 150, 0.08, 'sine', 0.07, out, -30);
      voice(ac, time + 0.06, 86, 0.09, 'triangle', 0.08, out);
    } else if (kind === 'block') {
      burst(ac, time, 0.09, 0.16, 160, 'lowpass', out);
      voice(ac, time, 72, 0.12, 'sine', 0.08, out, -20);
    } else if (kind === 'select') {
      voice(ac, time, 740, 0.045, 'sine', 0.03, out);
      voice(ac, time, 1180, 0.03, 'triangle', 0.012, out);
    } else if (kind === 'undo') {
      burst(ac, time, 0.08, 0.08, 500, 'bandpass', out);
      voice(ac, time, 420, 0.1, 'triangle', 0.04, out, -180);
    } else if (kind === 'ui') {
      voice(ac, time, 520, 0.05, 'sine', 0.03, out);
    } else if (kind === 'start') {
      voice(ac, time, 392, 0.12, 'triangle', 0.04, out);
      voice(ac, time + 0.1, 494, 0.14, 'triangle', 0.04, out);
      voice(ac, time + 0.2, 587, 0.22, 'sine', 0.035, out);
    } else if (kind === 'win') {
      voice(ac, time, 523, 0.16, 'triangle', 0.05, out);
      voice(ac, time + 0.12, 659, 0.16, 'triangle', 0.05, out);
      voice(ac, time + 0.24, 784, 0.18, 'triangle', 0.05, out);
      voice(ac, time + 0.38, 1046, 0.42, 'sine', 0.05, out);
      burst(ac, time + 0.38, 0.28, 0.06, 2400, 'highpass', out);
    }
  } catch {
    /* audio is optional */
  }
}
