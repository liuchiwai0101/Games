let ctx;
let muted = false;
let master;
let musicGain;
let noiseBuffer;

try {
  muted = localStorage.getItem('heibai-muted') === '1';
} catch {
  muted = false;
}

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
  musicGain.gain.value = 0.42;
  musicGain.connect(master);

  const pad = ac.createBufferSource();
  pad.buffer = noise(ac, 2);
  pad.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 360;
  const padGain = ac.createGain();
  padGain.gain.value = 0.035;
  pad.connect(low).connect(padGain).connect(musicGain);
  pad.start();

  for (const [freq, level] of [[110, 0.018], [164.81, 0.012], [220, 0.008]]) {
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
  filter.frequency.setValueAtTime(frequency, time);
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

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem('heibai-muted', muted ? '1' : '0');
  } catch {
    /* ignore private-mode storage */
  }
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
}

export function unlock() {
  const ac = audio();
  if (!ac) return;
  ensure(ac);
}

export function play(kind, detail = 0) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    if (kind === 'place') {
      burst(ac, time, 0.09, 0.2, 260, 'lowpass', out);
      voice(ac, time, 168, 0.11, 'sine', 0.16, out, -80);
      voice(ac, time, 480, 0.05, 'triangle', 0.035, out);
    } else if (kind === 'flip' || kind === 'tick') {
      const peak = kind === 'tick' ? 0.03 : 0.055;
      voice(ac, time, 720 + detail * 38, kind === 'tick' ? 0.04 : 0.05, 'triangle', peak, out);
      burst(ac, time, 0.03, peak, 2000 + detail * 70, 'highpass', out);
    } else if (kind === 'pass') {
      voice(ac, time, 523, 0.12, 'sine', 0.05, out);
      voice(ac, time + 0.12, 392, 0.16, 'sine', 0.045, out);
    } else if (kind === 'win') {
      voice(ac, time, 523, 0.14, 'triangle', 0.06, out);
      voice(ac, time + 0.12, 659, 0.14, 'triangle', 0.06, out);
      voice(ac, time + 0.24, 784, 0.16, 'triangle', 0.06, out);
      voice(ac, time + 0.38, 1046, 0.32, 'sine', 0.055, out);
      burst(ac, time + 0.38, 0.18, 0.05, 2400, 'highpass', out);
    } else if (kind === 'lose') {
      burst(ac, time, 0.28, 0.08, 180, 'lowpass', out);
      voice(ac, time, 392, 0.22, 'sine', 0.06, out, -40);
      voice(ac, time + 0.16, 311, 0.26, 'triangle', 0.05, out, -30);
      voice(ac, time + 0.34, 233, 0.4, 'sine', 0.05, out);
    } else if (kind === 'tie') {
      voice(ac, time, 440, 0.28, 'sine', 0.05, out);
      voice(ac, time, 554, 0.28, 'triangle', 0.04, out);
      voice(ac, time + 0.2, 659, 0.3, 'sine', 0.04, out);
    } else if (kind === 'hint') {
      voice(ac, time, 880, 0.08, 'sine', 0.04, out);
      voice(ac, time + 0.07, 1174, 0.12, 'triangle', 0.035, out);
    } else if (kind === 'undo') {
      voice(ac, time, 360, 0.1, 'sine', 0.05, out, -80);
      burst(ac, time, 0.06, 0.05, 500, 'lowpass', out);
    } else if (kind === 'deny') {
      burst(ac, time, 0.06, 0.08, 180, 'lowpass', out);
      voice(ac, time, 120, 0.08, 'sine', 0.05, out);
    } else if (kind === 'deal') {
      voice(ac, time, 392, 0.1, 'sine', 0.04, out);
      voice(ac, time + 0.08, 523, 0.14, 'triangle', 0.04, out);
    } else if (kind === 'ui') {
      voice(ac, time, 660, 0.06, 'sine', 0.035, out);
      voice(ac, time + 0.05, 880, 0.08, 'triangle', 0.03, out);
    }
  } catch {
    /* audio is optional */
  }
}
