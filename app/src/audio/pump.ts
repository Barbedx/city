// Sounds of a street pump, made on the spot: the lever and the running water.
import type { AudioEngine } from './engine';
import { noiseBurst, tone } from './synth';

/** The water sounds in pieces of this length, so that it stops with the stream, s. */
export const WATER_CHUNK_S = 0.3;

export function playPumpLever(audio: AudioEngine, down: boolean): void {
  audio.play({ sound: 'pump-lever', gain: down ? 0.5 : 0.35 }, v => {
    noiseBurst(v, { filter: 'bandpass', fromHz: 1900, toHz: 700, q: 3, seconds: 0.09, gain: 0.8 });
    tone(v, { type: 'triangle', fromHz: down ? 310 : 390, toHz: 170, seconds: 0.16, gain: 0.35 });
    // The rod knocks against its stop.
    tone(v, { fromHz: 120, toHz: 70, seconds: 0.12, gain: 0.5, at: 0.17 });
  });
}

/** `intoPalm`: softer than on the grate of the drain. */
export function playPumpWater(audio: AudioEngine, intoPalm: boolean): void {
  audio.play({ sound: 'pump-water', gain: intoPalm ? 0.3 : 0.45 }, v => {
    const high = intoPalm ? 1500 : 2600;
    // Pieces overlap: every one fades while the next one is there already.
    for (const at of [0, WATER_CHUNK_S / 2])
      noiseBurst(v, { filter: 'bandpass', fromHz: high, toHz: high * 0.8, q: 0.7, seconds: 0.45, gain: 0.4, at }); // prettier-ignore
    noiseBurst(v, { filter: 'lowpass', fromHz: 420, toHz: 300, seconds: 0.5, gain: 0.5 });
    for (let i = 0; i < 3; i++) {
      const fromHz = 500 + 700 * Math.random();
      const at = WATER_CHUNK_S * Math.random();
      tone(v, { fromHz, toHz: fromHz * 1.5, seconds: 0.05, gain: 0.07, at });
    }
  });
}
