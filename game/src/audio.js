// Tiny WebAudio synth: every sound is generated, no audio files. The context
// is created on the first user gesture (browser autoplay rules), so calling
// play() before that is a silent no-op.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, delay = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const amp = ac.createGain();
  amp.gain.value = gain;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export function play(name) {
  if (muted) return;
  switch (name) {
    case 'select': tone(660, 0.07, 'triangle', 0.07); break;
    case 'move': tone(320, 0.09, 'triangle', 0.05, 420); break;
    case 'step': tone(180 + Math.random() * 60, 0.05, 'triangle', 0.03); break;
    case 'sword': noise(0.12, 0.12); tone(900, 0.1, 'sawtooth', 0.04, 300); break;
    case 'arrow': tone(1200, 0.16, 'sine', 0.06, 500); break;
    case 'fire': noise(0.35, 0.14); tone(160, 0.3, 'sawtooth', 0.06, 60); break;
    case 'hit': tone(140, 0.14, 'square', 0.1, 70); noise(0.08, 0.08); break;
    case 'crit': tone(1500, 0.2, 'square', 0.08, 2400); noise(0.15, 0.12); break;
    case 'miss': tone(800, 0.14, 'sine', 0.05, 1400); break;
    case 'heal': tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.12); break;
    case 'death': tone(300, 0.45, 'triangle', 0.1, 60); break;
    case 'levelup': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.09, null, i * 0.09)); break;
    case 'turn': tone(440, 0.1, 'triangle', 0.06); tone(587, 0.12, 'triangle', 0.06, null, 0.09); break;
    case 'win': [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.1, null, i * 0.14)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.18)); break;
    default: break;
  }
}
