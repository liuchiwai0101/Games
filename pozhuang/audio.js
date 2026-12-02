let ctx;
let muted = false;

try {
  muted = localStorage.getItem('pozhuang-muted') === '1';
} catch {
  muted = false;
}

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem('pozhuang-muted', muted ? '1' : '0');
  } catch {
    /* ignore private-mode storage */
  }
}

function audio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlock() {
  audio();
}

function tone(ac, time, freq, dur, type, peak, slide = 0) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(48, freq + slide), time + dur);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

function crack(ac, time) {
  const length = Math.floor(ac.sampleRate * 0.06);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 1200;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(0.045, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(time);
}

export function play(kind, speed = 5) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    const time = ac.currentTime;
    if (kind === 'brick') {
      tone(ac, time, 560 + speed * 22, 0.09, 'triangle', 0.045);
      crack(ac, time);
    } else if (kind === 'paddle') {
      tone(ac, time, 210, 0.07, 'sine', 0.05);
      tone(ac, time, 420, 0.05, 'triangle', 0.02);
    } else if (kind === 'wall') {
      tone(ac, time, 360, 0.04, 'sine', 0.02);
    } else if (kind === 'life') {
      tone(ac, time, 240, 0.28, 'sawtooth', 0.03, -170);
    } else if (kind === 'serve') {
      tone(ac, time, 392, 0.08, 'sine', 0.04);
      tone(ac, time + 0.07, 620, 0.11, 'sine', 0.04);
    } else if (kind === 'level') {
      tone(ac, time, 523, 0.12, 'triangle', 0.045);
      tone(ac, time + 0.09, 659, 0.12, 'triangle', 0.045);
      tone(ac, time + 0.18, 784, 0.18, 'triangle', 0.05);
    } else if (kind === 'cap') {
      tone(ac, time, 740, 0.14, 'square', 0.02);
      tone(ac, time, 988, 0.16, 'triangle', 0.03);
    }
  } catch {
    /* audio is optional */
  }
}
