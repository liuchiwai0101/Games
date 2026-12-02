let ctx;
let muted = false;
let master;
let bedGain;
let bedOn = false;
let bedTimer = 0;
let pluckStep = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('pozhuang-muted') === '1';
} catch {
  muted = false;
}

const SCALE = [196, 220, 247, 262, 294, 330, 392, 440];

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

function makeNoise(ac, seconds) {
  const length = Math.floor(ac.sampleRate * seconds);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function noiseBurst(ac, time, seconds, peak, frequency, type) {
  const buffer = noiseBuffer || (noiseBuffer = makeNoise(ac, 1));
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, time);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + seconds);
  source.connect(filter).connect(gain).connect(master);
  source.start(time);
  source.stop(time + seconds + 0.02);
}

function tone(ac, time, freq, dur, type, peak, slide = 0) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(40, freq), time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), time + dur);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(gain).connect(master);
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

function ensure(ac) {
  if (master) return;
  master = ac.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ac.destination);
  bedGain = ac.createGain();
  bedGain.gain.value = 0;
  bedGain.connect(master);

  const pad = ac.createBufferSource();
  pad.buffer = makeNoise(ac, 2);
  pad.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 380;
  const padGain = ac.createGain();
  padGain.gain.value = 0.045;
  pad.connect(low).connect(padGain).connect(bedGain);
  pad.start();

  const drone = ac.createGain();
  drone.gain.value = 0.04;
  drone.connect(bedGain);
  for (const freq of [98, 146.8, 196]) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const voice = ac.createGain();
    voice.gain.value = freq === 98 ? 0.7 : 0.28;
    osc.connect(voice).connect(drone);
    osc.start();
  }
}

function pluck(ac, time, freq, peak) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, time);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 1.15);
  osc.connect(gain).connect(bedGain);
  osc.start(time);
  osc.stop(time + 1.25);
}

function scheduleBed() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  const time = ac.currentTime + 0.04;
  const freq = SCALE[pluckStep % SCALE.length];
  pluckStep += 1;
  pluck(ac, time, freq, 0.02);
  if (pluckStep % 4 === 0) pluck(ac, time + 0.08, freq / 2, 0.014);
  bedTimer = window.setTimeout(scheduleBed, 1500);
}

function startBed() {
  const ac = audio();
  if (!ac || muted || bedOn) return;
  ensure(ac);
  bedOn = true;
  bedGain.gain.setTargetAtTime(1, ac.currentTime, 0.35);
  scheduleBed();
}

function stopBed() {
  bedOn = false;
  window.clearTimeout(bedTimer);
  if (ctx && bedGain) bedGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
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
    if (kind === 'brick') {
      noiseBurst(ac, time, 0.09, 0.16, 1600 + speed * 40, 'bandpass');
      tone(ac, time, 140 + speed * 4, 0.08, 'sine', 0.08);
      tone(ac, time, 520 + speed * 28, 0.12, 'triangle', 0.07, 180);
      tone(ac, time + 0.02, 880 + speed * 18, 0.07, 'square', 0.025);
    } else if (kind === 'paddle') {
      noiseBurst(ac, time, 0.05, 0.1, 240, 'lowpass');
      tone(ac, time, 150, 0.09, 'sine', 0.09);
      tone(ac, time, 640, 0.05, 'triangle', 0.04);
    } else if (kind === 'wall') {
      noiseBurst(ac, time, 0.04, 0.05, 900, 'highpass');
      tone(ac, time, 480, 0.045, 'sine', 0.035);
    } else if (kind === 'life') {
      noiseBurst(ac, time, 0.2, 0.06, 300, 'lowpass');
      tone(ac, time, 320, 0.22, 'sawtooth', 0.04, -140);
      tone(ac, time + 0.12, 196, 0.28, 'triangle', 0.05, -60);
    } else if (kind === 'over') {
      noiseBurst(ac, time, 0.4, 0.08, 180, 'lowpass');
      tone(ac, time, 196, 0.45, 'sawtooth', 0.045, -80);
      tone(ac, time + 0.18, 156, 0.55, 'triangle', 0.05, -40);
      tone(ac, time + 0.42, 98, 0.7, 'sine', 0.06);
    } else if (kind === 'serve') {
      tone(ac, time, 392, 0.1, 'sine', 0.05);
      tone(ac, time + 0.08, 523, 0.12, 'triangle', 0.045);
      tone(ac, time + 0.16, 784, 0.16, 'sine', 0.04);
    } else if (kind === 'level') {
      tone(ac, time, 523, 0.14, 'triangle', 0.05);
      tone(ac, time + 0.1, 659, 0.14, 'triangle', 0.05);
      tone(ac, time + 0.2, 784, 0.16, 'triangle', 0.05);
      tone(ac, time + 0.32, 1046, 0.28, 'sine', 0.045);
      noiseBurst(ac, time + 0.32, 0.12, 0.04, 2000, 'highpass');
    } else if (kind === 'cap') {
      tone(ac, time, 740, 0.16, 'square', 0.03);
      tone(ac, time, 988, 0.2, 'triangle', 0.04);
      tone(ac, time + 0.08, 1174, 0.18, 'sine', 0.03);
    }
  } catch {
    /* audio is optional */
  }
}
