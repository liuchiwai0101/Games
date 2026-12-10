let ctx;
let master;
let muted = false;
let dripTimer = 0;
let noiseBuffer;

try {
  muted = localStorage.getItem('cailai-muted') === '1';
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

  const bed = ac.createGain();
  bed.gain.value = 1;
  bed.connect(master);

  const air = ac.createBufferSource();
  air.buffer = noise(ac, 2);
  air.loop = true;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 260;
  const airGain = ac.createGain();
  airGain.gain.value = 0.028;
  air.connect(low).connect(airGain).connect(bed);
  air.start();

  for (const [freq, level] of [[52, 0.018], [78, 0.01]]) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.value = level;
    osc.connect(gain).connect(bed);
    osc.start();
  }
}

function env(ac, time, dur, peak, dest) {
  const gain = ac.createGain();
  const top = Math.max(0.0002, peak);
  const hold = Math.max(0.045, dur);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(top, time + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + hold);
  gain.connect(dest);
  return gain;
}

function burst(ac, time, seconds, peak, frequency, type, dest) {
  const source = ac.createBufferSource();
  source.buffer = noise(ac, 1);
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(Math.max(80, frequency), time);
  if (type === 'bandpass' || type === 'lowpass') {
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * 0.55), time + seconds);
  }
  source.connect(filter).connect(env(ac, time, seconds, peak, dest));
  source.start(time);
  source.stop(time + seconds + 0.02);
}

function voice(ac, time, freq, dur, type, peak, dest, slide = 0) {
  const osc = ac.createOscillator();
  osc.type = type;
  const start = Math.max(40, freq);
  osc.frequency.setValueAtTime(start, time);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, start + slide), time + dur);
  osc.connect(env(ac, time, dur, peak, dest));
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

function drip() {
  if (muted) return;
  const ac = audio();
  if (!ac || !master) return;
  const time = ac.currentTime;
  voice(ac, time, 1680, 0.09, 'sine', 0.025, master, -1100);
  burst(ac, time, 0.04, 0.03, 2200, 'highpass', master);
}

function stopDrips() {
  window.clearTimeout(dripTimer);
  dripTimer = 0;
}

function startDrips() {
  if (muted || dripTimer) return;
  dripTimer = window.setTimeout(() => {
    dripTimer = 0;
    drip();
    startDrips();
  }, 2600 + Math.random() * 4200);
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem('cailai-muted', muted ? '1' : '0');
  } catch {
    /* private mode */
  }
  const ac = ctx;
  if (ac && master) {
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, 0.04);
  }
  if (muted) stopDrips();
  else startDrips();
}

export function unlock() {
  const ac = audio();
  if (!ac) return;
  ensure(ac);
  if (!muted) startDrips();
}

export function play(kind) {
  if (muted) return;
  try {
    const ac = audio();
    if (!ac) return;
    ensure(ac);
    const time = ac.currentTime;
    const out = master;
    if (kind === 'dig') {
      burst(ac, time, 0.06, 0.18, 1600, 'bandpass', out);
      voice(ac, time, 240, 0.05, 'sine', 0.07, out, -90);
    } else if (kind === 'flood') {
      burst(ac, time, 0.16, 0.14, 520, 'lowpass', out);
      voice(ac, time, 180, 0.12, 'triangle', 0.04, out, -40);
      voice(ac, time + 0.05, 420, 0.08, 'sine', 0.03, out);
    } else if (kind === 'flag') {
      voice(ac, time, 520, 0.05, 'triangle', 0.06, out);
      voice(ac, time + 0.045, 780, 0.07, 'sine', 0.04, out);
    } else if (kind === 'unflag') {
      voice(ac, time, 640, 0.08, 'triangle', 0.05, out, -280);
    } else if (kind === 'deny') {
      voice(ac, time, 140, 0.07, 'sine', 0.05, out, -40);
    } else if (kind === 'blast') {
      burst(ac, time, 0.42, 0.28, 180, 'lowpass', out);
      burst(ac, time, 0.12, 0.16, 1400, 'bandpass', out);
      voice(ac, time, 98, 0.55, 'sine', 0.16, out, -50);
      voice(ac, time + 0.08, 70, 0.7, 'triangle', 0.08, out);
    } else if (kind === 'win') {
      voice(ac, time, 392, 0.22, 'sine', 0.06, out);
      voice(ac, time + 0.14, 494, 0.22, 'sine', 0.055, out);
      voice(ac, time + 0.28, 587, 0.26, 'triangle', 0.05, out);
      voice(ac, time + 0.44, 784, 0.42, 'sine', 0.05, out);
      burst(ac, time + 0.44, 0.18, 0.05, 2400, 'highpass', out);
    } else if (kind === 'ui') {
      voice(ac, time, 880, 0.04, 'sine', 0.035, out);
    }
  } catch {
    /* audio is optional */
  }
}
