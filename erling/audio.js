let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;

try {
  muted = localStorage.getItem('erling-muted') === '1';
} catch {
  muted = false;
}

const STEP = 0.52;
const GLASS = [523.25, 0, 659.25, 783.99, 0, 880, 659.25, 587.33];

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

function ensure(ac) {
  if (master) return;
  master = ac.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ac.destination);
  musicGain = ac.createGain();
  musicGain.gain.value = 0.85;
  musicGain.connect(master);
  for (const [freq, level] of [[110, 0.03], [164.81, 0.018], [220, 0.01]]) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ac.createGain();
    gain.gain.value = level;
    osc.connect(filter).connect(gain).connect(musicGain);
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

function voice(ac, time, freq, dur, type, peak, dest, slide = 0) {
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(40, freq), time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), time + dur);
  osc.connect(env(ac, time, dur, peak, dest));
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

function tone(ac, time, freq) {
  voice(ac, time, freq, 0.42, 'triangle', 0.028, musicGain);
  voice(ac, time, freq * 2, 0.22, 'sine', 0.01, musicGain);
}

function scheduleLoop() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + 0.05;
  for (let i = 0; i < GLASS.length; i += 1) {
    if (GLASS[i]) tone(ac, start + i * STEP, GLASS[i]);
  }
  bedTimer = window.setTimeout(scheduleLoop, GLASS.length * STEP * 1000 - 80);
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
    localStorage.setItem('erling-muted', muted ? '1' : '0');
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

function pitch(value) {
  const step = Math.max(0, Math.round(Math.log2(value)) - 2);
  const pentatonic = [0, 2, 4, 7, 9];
  const semi = pentatonic[step % 5] + 12 * Math.floor(step / 5);
  return 392 * 2 ** (semi / 12);
}

export function play(kind, value = 4) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    if (kind === 'slide') {
      voice(ac, time, 740, 0.045, 'sine', 0.035, out);
      voice(ac, time, 1480, 0.03, 'triangle', 0.012, out);
    } else if (kind === 'merge') {
      const freq = pitch(value);
      const peak = Math.min(0.16, 0.06 + Math.log2(value) * 0.008);
      voice(ac, time, freq, 0.16, 'triangle', peak, out);
      voice(ac, time, freq * 2, 0.12, 'sine', peak * 0.35, out);
      if (value >= 128) voice(ac, time + 0.05, freq * 1.5, 0.14, 'sine', peak * 0.28, out);
      if (value >= 512) voice(ac, time + 0.08, freq * 2, 0.2, 'triangle', 0.04, out, freq * 0.2);
    } else if (kind === 'block') {
      voice(ac, time, 150, 0.09, 'sine', 0.06, out, -50);
      voice(ac, time, 90, 0.1, 'triangle', 0.04, out);
    } else if (kind === 'win') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        voice(ac, time + index * 0.09, freq, 0.22, 'triangle', 0.07, out);
        voice(ac, time + index * 0.09, freq * 2, 0.16, 'sine', 0.02, out);
      });
    } else if (kind === 'lose') {
      voice(ac, time, 392, 0.28, 'sine', 0.07, out, -80);
      voice(ac, time + 0.16, 311, 0.32, 'triangle', 0.06, out, -40);
      voice(ac, time + 0.34, 196, 0.5, 'sine', 0.06, out);
    } else if (kind === 'undo') {
      voice(ac, time, 660, 0.08, 'sine', 0.04, out);
      voice(ac, time + 0.07, 440, 0.1, 'triangle', 0.04, out);
    } else if (kind === 'ui') {
      voice(ac, time, 520, 0.07, 'sine', 0.04, out);
      voice(ac, time + 0.06, 780, 0.09, 'triangle', 0.035, out);
    }
  } catch {
    /* audio is optional */
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopBed();
  else if (!muted && ctx) startBed();
});
