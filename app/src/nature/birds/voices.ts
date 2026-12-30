// The voices of the birds, made of tones and noise: no recordings.
import { noiseBurst, tone, type Voice } from '../../audio/synth';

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
