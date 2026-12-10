let ctx;
let muted = false;
let master;
let musicGain;
let bedOn = false;
let bedTimer = 0;
let noiseBuffer;
let step = 0;

try {
  muted = localStorage.getItem('shudu-muted') === '1';
} catch {
  muted = false;
}

const BELLS = [196, 247, 294, 330, 392, 330, 294, 247];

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
  low.frequency.value = 280;
  const padGain = ac.createGain();
  padGain.gain.value = 0.012;
  pad.connect(low).connect(padGain).connect(musicGain);
  pad.start();

  for (const [freq, level] of [[98, 0.012], [147, 0.008], [196, 0.006]]) {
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

function scheduleBed() {
  if (!bedOn || muted) return;
  const ac = audio();
  if (!ac) return;
  ensure(ac);
  const freq = BELLS[step % BELLS.length];
  step += 1;
  voice(ac, ac.currentTime + 0.02, freq, 1.5, 'sine', 0.02, musicGain);
  voice(ac, ac.currentTime + 0.02, freq * 2, 0.7, 'triangle', 0.006, musicGain);
  bedTimer = window.setTimeout(scheduleBed, 1800);
}

function startBed() {
  const ac = audio();
  if (!ac || muted || bedOn) return;
  ensure(ac);
  bedOn = true;
  scheduleBed();
}

function stopBed() {
  bedOn = false;
  window.clearTimeout(bedTimer);
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem('shudu-muted', muted ? '1' : '0');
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

export function play(kind) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    if (kind === 'select') {
      voice(ac, time, 740, 0.04, 'sine', 0.03, out);
    } else if (kind === 'place') {
      voice(ac, time, 523, 0.09, 'triangle', 0.05, out);
      voice(ac, time + 0.04, 784, 0.12, 'sine', 0.035, out);
    } else if (kind === 'note') {
      voice(ac, time, 988, 0.045, 'sine', 0.025, out);
    } else if (kind === 'conflict') {
      burst(ac, time, 0.16, 0.08, 180, 'lowpass', out);
      voice(ac, time, 196, 0.18, 'triangle', 0.05, out, -70);
      voice(ac, time, 185, 0.18, 'sine', 0.03, out, -40);
    } else if (kind === 'erase') {
      burst(ac, time, 0.08, 0.04, 900, 'bandpass', out);
      voice(ac, time, 320, 0.06, 'sine', 0.03, out, -80);
    } else if (kind === 'undo') {
      voice(ac, time, 494, 0.08, 'sine', 0.035, out, -120);
    } else if (kind === 'hint') {
      voice(ac, time, 523, 0.1, 'triangle', 0.04, out);
      voice(ac, time + 0.08, 659, 0.1, 'triangle', 0.04, out);
      voice(ac, time + 0.16, 784, 0.16, 'sine', 0.04, out);
    } else if (kind === 'lock') {
      voice(ac, time, 180, 0.05, 'sine', 0.03, out);
    } else if (kind === 'unit') {
      voice(ac, time, 659, 0.1, 'triangle', 0.04, out);
      voice(ac, time + 0.08, 880, 0.16, 'sine', 0.04, out);
    } else if (kind === 'win') {
      [523, 587, 659, 784, 880, 1046].forEach((freq, index) => {
        voice(ac, time + index * 0.09, freq, 0.28, 'triangle', 0.05, out);
        voice(ac, time + index * 0.09, freq * 2, 0.16, 'sine', 0.012, out);
      });
      burst(ac, time + 0.45, 0.3, 0.04, 2400, 'highpass', out);
    } else if (kind === 'ui') {
      voice(ac, time, 620, 0.04, 'sine', 0.03, out);
    }
  } catch {
    /* audio is optional */
  }
}
