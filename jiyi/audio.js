let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('jiyi-muted') === '1';
} catch {
  muted = false;
}

const STEP = 0.42;
const BASS = [98, 0, 0, 82, 0, 110, 0, 0, 98, 0, 73, 0, 0, 87, 0, 0];
const LEAD = [392, 0, 440, 0, 523, 0, 440, 392, 0, 330, 392, 440, 0, 523, 587, 440];
const TICK = [0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0];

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
  master.gain.value = muted ? 0 : 0.92;
  master.connect(ac.destination);
  musicGain = ac.createGain();
  musicGain.gain.value = 0.72;
  musicGain.connect(master);

  const pad = ac.createBufferSource();
  pad.buffer = noise(ac, 2);
  pad.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 380;
  const padGain = ac.createGain();
  padGain.gain.value = 0.04;
  pad.connect(low).connect(padGain).connect(musicGain);
  pad.start();

  for (const [freq, level] of [[73.4, 0.028], [110, 0.016], [146.8, 0.01]]) {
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
  if (type === 'bandpass') filter.frequency.exponentialRampToValueAtTime(Math.max(140, frequency * 0.45), time + seconds);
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

function pluck(ac, time, freq, peak, dur) {
  voice(ac, time, freq, dur, 'triangle', peak, musicGain);
  voice(ac, time, freq * 2, dur * 0.4, 'sine', peak * 0.26, musicGain);
}

function scheduleLoop() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + 0.05;
  for (let i = 0; i < 16; i += 1) {
    const time = start + i * STEP;
    if (BASS[i]) voice(ac, time, BASS[i], 0.52, 'sine', 0.046, musicGain);
    if (LEAD[i]) pluck(ac, time, LEAD[i], 0.03, 0.38);
    if (TICK[i]) burst(ac, time, 0.04, 0.016, 2600, 'highpass', musicGain);
  }
  bedTimer = window.setTimeout(scheduleLoop, 16 * STEP * 1000 - 80);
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
    localStorage.setItem('jiyi-muted', muted ? '1' : '0');
  } catch {
    /* ignore private-mode storage */
  }
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 0.92, ctx.currentTime, 0.04);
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
    if (kind === 'deal') {
      burst(ac, time, 0.2, 0.14, 1600, 'bandpass', out);
      burst(ac, time, 0.24, 0.1, 280, 'lowpass', out);
      voice(ac, time, 174, 0.18, 'sine', 0.055, out, -36);
    } else if (kind === 'flip') {
      burst(ac, time, 0.07, 0.13, 2400, 'highpass', out);
      voice(ac, time, 620, 0.08, 'triangle', 0.048, out, 160);
    } else if (kind === 'peek') {
      burst(ac, time, 0.16, 0.08, 1800, 'bandpass', out);
      voice(ac, time, 494, 0.16, 'sine', 0.04, out, 80);
    } else if (kind === 'match') {
      const tone = 523 + Math.min(6, combo) * 36;
      voice(ac, time, tone, 0.16, 'triangle', 0.07, out);
      voice(ac, time + 0.08, tone * 1.25, 0.22, 'sine', 0.055, out);
      burst(ac, time, 0.12, 0.055, 2600, 'highpass', out);
    } else if (kind === 'miss') {
      voice(ac, time, 156, 0.14, 'sine', 0.06, out, -28);
      burst(ac, time, 0.06, 0.05, 220, 'lowpass', out);
    } else if (kind === 'hint') {
      voice(ac, time, 784, 0.1, 'sine', 0.04, out);
      voice(ac, time + 0.08, 988, 0.14, 'triangle', 0.034, out);
    } else if (kind === 'invalid') {
      voice(ac, time, 130, 0.1, 'sine', 0.05, out, -20);
    } else if (kind === 'win') {
      [523, 659, 784, 1046].forEach((freq, index) => {
        voice(ac, time + index * 0.11, freq, 0.28, 'triangle', 0.07, out);
        voice(ac, time + index * 0.11, freq * 2, 0.16, 'sine', 0.02, out);
      });
      burst(ac, time + 0.34, 0.42, 0.08, 1800, 'highpass', out);
      voice(ac, time + 0.42, 146, 0.62, 'sine', 0.06, out);
    }
  } catch {
    /* audio is optional */
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopBed();
  else if (!muted && ctx) startBed();
});
