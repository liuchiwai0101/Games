let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('pozhuang-muted') === '1';
} catch {
  muted = false;
}

const STEP = 0.28;
const BASS = [98, 0, 98, 73, 110, 0, 98, 87, 98, 0, 123, 110, 87, 0, 98, 73];
const LEAD = [392, 0, 440, 494, 0, 440, 392, 330, 294, 330, 392, 0, 440, 494, 392, 330];
const KICK = [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0];
const HAT = [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1];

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
  musicGain.gain.value = 0.9;
  musicGain.connect(master);

  const pad = ac.createBufferSource();
  pad.buffer = noise(ac, 2);
  pad.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 520;
  const padGain = ac.createGain();
  padGain.gain.value = 0.07;
  pad.connect(low).connect(padGain).connect(musicGain);
  pad.start();

  for (const [freq, level] of [[98, 0.05], [146.8, 0.03], [196, 0.02]]) {
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    const gain = ac.createGain();
    gain.gain.value = level;
    osc.connect(filter).connect(gain).connect(musicGain);
    osc.start();
  }
}

function env(ac, time, dur, peak, dest) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  gain.connect(dest);
  return gain;
}

function burst(ac, time, seconds, peak, frequency, type, dest) {
  const source = ac.createBufferSource();
  source.buffer = noise(ac, 1);
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, time);
  if (type === 'bandpass') filter.frequency.exponentialRampToValueAtTime(Math.max(120, frequency * 0.4), time + seconds);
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

function bass(ac, time, freq) {
  voice(ac, time, freq, 0.24, 'sawtooth', 0.07, musicGain);
  voice(ac, time, freq / 2, 0.28, 'sine', 0.08, musicGain);
}

function lead(ac, time, freq) {
  voice(ac, time, freq, 0.22, 'triangle', 0.045, musicGain);
  voice(ac, time, freq * 2, 0.12, 'sine', 0.018, musicGain);
}

function kick(ac, time) {
  voice(ac, time, 140, 0.16, 'sine', 0.16, musicGain, -90);
  burst(ac, time, 0.05, 0.08, 180, 'lowpass', musicGain);
}

function hat(ac, time) {
  burst(ac, time, 0.04, 0.035, 6000, 'highpass', musicGain);
}

function scheduleLoop() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + 0.06;
  for (let i = 0; i < 16; i += 1) {
    const time = start + i * STEP;
    if (BASS[i]) bass(ac, time, BASS[i]);
    if (LEAD[i]) lead(ac, time, LEAD[i]);
    if (KICK[i]) kick(ac, time);
    if (HAT[i]) hat(ac, time);
  }
  bedTimer = window.setTimeout(scheduleLoop, 16 * STEP * 1000 - 70);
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
    localStorage.setItem('pozhuang-muted', muted ? '1' : '0');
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

export function play(kind, speed = 5) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    if (kind === 'brick') {
      burst(ac, time, 0.12, 0.28, 1800 + speed * 30, 'bandpass', out);
      burst(ac, time, 0.08, 0.16, 400, 'lowpass', out);
      voice(ac, time, 180, 0.09, 'sine', 0.14, out);
      voice(ac, time, 640 + speed * 24, 0.16, 'triangle', 0.1, out, 220);
      voice(ac, time + 0.03, 980 + speed * 12, 0.1, 'square', 0.04, out);
    } else if (kind === 'paddle') {
      burst(ac, time, 0.07, 0.18, 220, 'lowpass', out);
      voice(ac, time, 110, 0.12, 'sine', 0.16, out, -40);
      voice(ac, time, 520, 0.07, 'triangle', 0.07, out);
    } else if (kind === 'wall') {
      burst(ac, time, 0.05, 0.12, 1400, 'highpass', out);
      voice(ac, time, 740, 0.06, 'square', 0.05, out);
      voice(ac, time, 320, 0.05, 'sine', 0.04, out);
    } else if (kind === 'life') {
      burst(ac, time, 0.28, 0.12, 240, 'lowpass', out);
      voice(ac, time, 392, 0.24, 'sawtooth', 0.07, out, -160);
      voice(ac, time + 0.16, 220, 0.36, 'triangle', 0.08, out, -70);
    } else if (kind === 'over') {
      burst(ac, time, 0.55, 0.14, 160, 'lowpass', out);
      voice(ac, time, 196, 0.7, 'sine', 0.1, out);
      voice(ac, time, 198, 0.7, 'sine', 0.06, out);
      voice(ac, time + 0.18, 156, 0.8, 'triangle', 0.07, out, -30);
      voice(ac, time + 0.45, 98, 1.1, 'sine', 0.08, out);
    } else if (kind === 'serve') {
      voice(ac, time, 392, 0.12, 'triangle', 0.07, out);
      voice(ac, time + 0.09, 523, 0.14, 'triangle', 0.07, out);
      voice(ac, time + 0.18, 784, 0.22, 'sine', 0.06, out);
    } else if (kind === 'level') {
      voice(ac, time, 523, 0.16, 'triangle', 0.07, out);
      voice(ac, time + 0.12, 659, 0.16, 'triangle', 0.07, out);
      voice(ac, time + 0.24, 784, 0.18, 'triangle', 0.07, out);
      voice(ac, time + 0.36, 1046, 0.36, 'sine', 0.07, out);
      burst(ac, time + 0.36, 0.2, 0.08, 2400, 'highpass', out);
    } else if (kind === 'cap') {
      voice(ac, time, 880, 0.18, 'square', 0.04, out);
      voice(ac, time, 1174, 0.24, 'triangle', 0.05, out);
    }
  } catch {
    /* audio is optional */
  }
}
