export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;
  let musicGain = null;
  let started = false;
  let step = 0;
  let timer = 0;
  let noiseBuffer = null;
  try {
    muted = localStorage.getItem('jgsg-mute') === '1';
  } catch {
    muted = false;
  }

  const PLUCK = [293.66, 329.63, 392, 440, 587.33];
  const BASS = [146.83, 0, 110, 0, 146.83, 98, 130.81, 0];

  function ac() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function noise(c, seconds) {
    if (noiseBuffer) return noiseBuffer;
    const length = Math.floor(c.sampleRate * seconds);
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    noiseBuffer = buffer;
    return buffer;
  }

  function dest() {
    return master || ctx.destination;
  }

  function tone(freq, duration, type, gainValue, delay = 0) {
    const c = ac();
    if (!c || muted) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const start = c.currentTime + delay;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(dest());
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function knock(freq, gainValue) {
    const c = ac();
    if (!c || muted) return;
    const length = Math.floor(c.sampleRate * 0.11);
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
    const source = c.createBufferSource();
    source.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = c.createGain();
    gain.gain.value = gainValue;
    source.connect(filter).connect(gain).connect(dest());
    source.start();
    tone(freq / 2, 0.16, 'sine', gainValue * 0.45);
    tone(freq * 1.5, 0.1, 'triangle', gainValue * 0.2, 0.02);
  }

  function pluck(c, time, freq, peak) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.985, time + 0.45);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.7);
    osc.connect(gain).connect(musicGain);
    osc.start(time);
    osc.stop(time + 0.74);
  }

  function clock() {
    if (!started) return;
    const c = ac();
    if (c && !muted && musicGain) {
      const now = c.currentTime + 0.02;
      if (step % 2 === 0) pluck(c, now, PLUCK[step % PLUCK.length], 0.045);
      const bass = BASS[step % BASS.length];
      if (bass) pluck(c, now, bass, 0.05);
      step += 1;
    }
    timer = window.setTimeout(clock, 760);
  }

  function prime() {
    const c = ac();
    if (!c || started) return;
    started = true;
    master = c.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(c.destination);
    musicGain = c.createGain();
    musicGain.gain.value = 0.7;
    musicGain.connect(master);

    const air = c.createBufferSource();
    air.buffer = noise(c, 2);
    air.loop = true;
    const low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 420;
    const airGain = c.createGain();
    airGain.gain.value = 0.035;
    air.connect(low).connect(airGain).connect(musicGain);
    air.start();

    for (const [freq, level] of [[146.83, 0.028], [220, 0.016], [293.66, 0.01]]) {
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = c.createGain();
      gain.gain.value = level;
      osc.connect(gain).connect(musicGain);
      osc.start();
    }
    timer = window.setTimeout(clock, 280);
  }

  return {
    get muted() {
      return muted;
    },
    prime,
    toggle() {
      muted = !muted;
      try {
        localStorage.setItem('jgsg-mute', muted ? '1' : '0');
      } catch {
        /* ignore */
      }
      if (!muted) prime();
      if (master) master.gain.value = muted ? 0 : 1;
      return muted;
    },
    place(player) {
      prime();
      if (player === 'X') {
        knock(420, 0.28);
        tone(784, 0.16, 'triangle', 0.05, 0.03);
      } else {
        tone(880, 0.2, 'sine', 0.07);
        tone(1318, 0.24, 'triangle', 0.04, 0.04);
        tone(1760, 0.12, 'sine', 0.02, 0.08);
      }
    },
    vanish() {
      tone(494, 0.14, 'sine', 0.05);
      tone(330, 0.22, 'triangle', 0.04, 0.05);
      tone(220, 0.26, 'sine', 0.03, 0.1);
    },
    fanfare(kind) {
      prime();
      if (kind === 'draw') {
        tone(392, 0.28, 'sine', 0.05);
        tone(330, 0.36, 'triangle', 0.045, 0.12);
        tone(247, 0.42, 'sine', 0.04, 0.22);
        return;
      }
      [392, 494, 587, 784, 1174].forEach((freq, i) => tone(freq, 0.32, 'triangle', 0.06, i * 0.09));
      tone(196, 0.5, 'sine', 0.05, 0.05);
    },
  };
}
