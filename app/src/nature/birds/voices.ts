// The voices of the birds, made of tones and noise: no recordings.
import { noiseBurst, tone, type Voice } from '../../audio/synth';

/** Syllables of a crow: start and length s, pitch at its start, middle and end Hz, level. */
const CROW = [
  [0, 0.2, 480, 640, 600, 0.55],
  [0.26, 0.17, 620, 720, 690, 0.7],
  [0.47, 0.3, 700, 860, 800, 0.9],
  [0.82, 0.85, 800, 900, 430, 1],
] as const;

/** «Ку-ку-рі-ку»: a rough tone through the two openings of the throat. */
export function crow(v: Voice, random: () => number): void {
  const own = 0.9 + random() * 0.2;
  const low = v.ctx.createBiquadFilter();
  const high = v.ctx.createBiquadFilter();
  const mix = v.ctx.createGain();
  low.type = high.type = 'bandpass';
  low.frequency.value = 1150 * own;
  high.frequency.value = 2500 * own;
  low.Q.value = 1.4;
  high.Q.value = 3;
  mix.gain.value = 0.5;
  low.connect(v.out);
  high.connect(mix).connect(v.out);
  for (const [at, seconds, from, top, to, level] of CROW) {
    const osc = v.ctx.createOscillator();
    const amp = v.ctx.createGain();
    const t = v.t + at * own;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(from * own, t);
    osc.frequency.linearRampToValueAtTime(top * own, t + seconds * 0.35);
    osc.frequency.linearRampToValueAtTime(to * own, t + seconds);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(level, t + 0.03);
    amp.gain.setValueAtTime(level, t + seconds * 0.6);
    amp.gain.linearRampToValueAtTime(0, t + seconds);
    osc.connect(amp);
    amp.connect(low);
    amp.connect(high);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }
}

/** Two or three soft clucks, or the shriek of a frightened hen. */
export function cluck(v: Voice, random: () => number, frightened: boolean): void {
  const count = frightened ? 4 : 2 + Math.floor(random() * 2);
  for (let i = 0; i < count; i++) {
    const at = i * (frightened ? 0.13 : 0.3) + random() * 0.05;
    const hz = (frightened ? 880 : 520) * (0.9 + random() * 0.25);
    tone(v, { type: 'triangle', fromHz: hz, toHz: hz * 0.62, seconds: 0.09, gain: 0.7, at });
    noiseBurst(v, {
      filter: 'bandpass',
      fromHz: 1700,
      toHz: 900,
      q: 2,
      seconds: 0.05,
      gain: 0.35,
      at,
    });
  }
}

/** The cooing of a pigeon: a low rolling tone with a swell in its middle. */
export function coo(v: Voice, random: () => number): void {
  const hz = 290 + random() * 60;
  for (const [at, seconds, gain] of [
    [0, 0.22, 0.4],
    [0.28, 0.5, 0.8],
    [0.84, 0.28, 0.45],
  ] as const)
    for (let i = 0; i * 0.045 < seconds; i++) {
      const swell = Math.sin(((i * 0.045) / seconds) * Math.PI);
      tone(v, {
        fromHz: hz * (1 + 0.18 * swell),
        toHz: hz * (1 + 0.14 * swell),
        seconds: 0.07,
        gain: gain * (0.35 + 0.65 * swell),
        at: at + i * 0.045,
      });
    }
}

/** The clatter of wings when a flock goes up. */
export function clatter(v: Voice, random: () => number): void {
  for (let i = 0; i < 16; i++)
    noiseBurst(v, {
      filter: 'bandpass',
      fromHz: 1300 + random() * 900,
      toHz: 600,
      q: 0.9,
      seconds: 0.05,
      gain: 0.75 * (1 - i / 20),
      at: i * 0.062 + random() * 0.03,
    });
}
