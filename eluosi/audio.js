let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;

try {
  muted = localStorage.getItem('eluosi-muted') === '1';
} catch {
  muted = false;
}

const STEP = 0.42;
const TUNE = [392, 0, 493.88, 587.33, 0, 523.25, 392, 329.63, 0, 392, 440, 0];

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
  musicGain.gain.value = 0.78;
  musicGain.connect(master);
  for (const [freq, level] of [[98, 0.028], [146.83, 0.016], [196, 0.01]]) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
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
  voice(ac, time, freq, 0.36, 'triangle', 0.026, musicGain);
  voice(ac, time, freq * 2, 0.18, 'sine', 0.01, musicGain);
}

function scheduleLoop() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + 0.05;
  for (let i = 0; i < TUNE.length; i += 1) {
    if (TUNE[i]) tone(ac, start + i * STEP, TUNE[i]);
  }
  bedTimer = window.setTimeout(scheduleLoop, TUNE.length * STEP * 1000 - 80);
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
    localStorage.setItem('eluosi-muted', muted ? '1' : '0');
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

export function play(kind, value = 1) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    if (kind === 'move') {
      voice(ac, time, 620, 0.04, 'sine', 0.03, out);
    } else if (kind === 'rotate') {
      voice(ac, time, 740, 0.05, 'triangle', 0.035, out);
      voice(ac, time, 980, 0.04, 'sine', 0.016, out);
    } else if (kind === 'soft') {
      voice(ac, time, 280, 0.035, 'sine', 0.022, out);
    } else if (kind === 'hard') {
      voice(ac, time, 160, 0.1, 'sine', 0.07, out, -40);
      voice(ac, time, 90, 0.12, 'triangle', 0.045, out);
    } else if (kind === 'lock') {
      voice(ac, time, 210, 0.08, 'triangle', 0.05, out, -30);
    } else if (kind === 'clear') {
      const base = 440 + value * 40;
      voice(ac, time, base, 0.14, 'triangle', 0.07, out);
      voice(ac, time + 0.07, base * 1.25, 0.16, 'sine', 0.05, out);
      if (value >= 3) voice(ac, time + 0.14, base * 1.5, 0.2, 'triangle', 0.045, out);
    } else if (kind === 'tetris') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        voice(ac, time + index * 0.08, freq, 0.2, 'triangle', 0.07, out);
        voice(ac, time + index * 0.08, freq * 2, 0.14, 'sine', 0.02, out);
      });
    } else if (kind === 'level') {
      voice(ac, time, 392, 0.1, 'triangle', 0.05, out);
      voice(ac, time + 0.09, 523.25, 0.14, 'sine', 0.045, out);
    } else if (kind === 'lose') {
      voice(ac, time, 392, 0.28, 'sine', 0.07, out, -80);
      voice(ac, time + 0.16, 311, 0.32, 'triangle', 0.06, out, -40);
      voice(ac, time + 0.34, 196, 0.5, 'sine', 0.06, out);
    } else if (kind === 'start') {
      voice(ac, time, 329.63, 0.1, 'triangle', 0.05, out);
      voice(ac, time + 0.08, 392, 0.12, 'triangle', 0.05, out);
      voice(ac, time + 0.16, 523.25, 0.2, 'sine', 0.05, out);
    } else if (kind === 'pause') {
      voice(ac, time, 311, 0.12, 'sine', 0.04, out);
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
