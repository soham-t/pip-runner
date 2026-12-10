let ac = null;
let muted = false;

export function unlockAudio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ac = new AC();
  }
  ac?.resume?.();
}

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'square', vol = 0.06, slideTo = null, delay = 0) {
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(dur, vol = 0.12) {
  if (!ac || muted) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  const g = ac.createGain();
  g.gain.value = vol;
  src.buffer = buf;
  src.connect(g).connect(ac.destination);
  src.start();
}

export const sfx = {
  jump: () => tone(330, 0.15, 'square', 0.05, 660),
  coin: () => { tone(988, 0.06, 'square', 0.04); tone(1319, 0.12, 'square', 0.04, null, 0.06); },
  punch: () => noise(0.08, 0.12),
  slap: () => { noise(0.05, 0.22); tone(1200, 0.05, 'square', 0.04, 500); },
  smash: () => { noise(0.25, 0.18); tone(150, 0.2, 'sawtooth', 0.05, 60); },
  splash: () => { noise(0.3, 0.14); tone(400, 0.2, 'sine', 0.04, 120); },
  sizzle: () => { noise(0.45, 0.1); tone(900, 0.3, 'sawtooth', 0.02, 300); },
  appleShot: () => tone(260, 0.12, 'sawtooth', 0.05, 520),
  crack: () => { noise(0.3, 0.2); tone(300, 0.25, 'square', 0.05, 90); },
  clang: () => { tone(1400, 0.08, 'square', 0.05, 900); noise(0.05, 0.08); },
  hurt: () => tone(220, 0.3, 'sawtooth', 0.07, 80),
  shot: () => tone(880, 0.07, 'square', 0.03, 440),
  hit: () => tone(180, 0.06, 'square', 0.05, 120),
  levelUp: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'square', 0.05, null, i * 0.09)),
  powerup: () => [660, 880, 1175].forEach((f, i) => tone(f, 0.1, 'triangle', 0.05, null, i * 0.07)),
  grow: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.09, 'triangle', 0.06, null, i * 0.05)),
  shrink: () => [784, 659, 523, 392].forEach((f, i) => tone(f, 0.08, 'triangle', 0.06, null, i * 0.05)),
  door: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.1, 'triangle', 0.05, null, i * 0.06)),
  combo: () => { tone(784, 0.08, 'square', 0.04); tone(1047, 0.14, 'square', 0.04, null, 0.08); },
  power: () => [440, 660, 990].forEach((f, i) => tone(f, 0.12, 'sawtooth', 0.04, null, i * 0.06)),
  splat: () => { noise(0.2, 0.15); tone(200, 0.15, 'sine', 0.05, 80); },
  note: () => tone(1568, 0.08, 'triangle', 0.05),
  warn: () => { tone(523, 0.15, 'square', 0.05); tone(392, 0.25, 'square', 0.05, null, 0.18); },
  laugh: () => [0, 0.12, 0.24, 0.36].forEach((d, i) => tone(300 - i * 30, 0.1, 'sawtooth', 0.05, null, d)),
  crash: () => { noise(0.6, 0.2); tone(220, 0.6, 'sawtooth', 0.06, 40); },
  victory: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.16, 'square', 0.05, null, i * 0.14)),
  over: () => [523, 392, 330, 262].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, null, i * 0.18)),
};
