// The boot, the woodwork, and what follows a shot: made on the spot, no recordings.
import type { AudioEngine } from '../audio/engine';
import { noiseBurst, tone } from '../audio/synth';

export function playBoot(audio: AudioEngine): void {
  audio.play({ sound: 'ball-kick', gain: 0.7 }, voice => {
    tone(voice, { fromHz: 170, toHz: 60, seconds: 0.13, gain: 0.9 });
    noiseBurst(voice, { filter: 'lowpass', fromHz: 1800, toHz: 300, seconds: 0.06, gain: 0.5 });
  });
}

export function playWood(audio: AudioEngine): void {
  audio.play({ sound: 'ball-post', gain: 0.6 }, voice => {
    tone(voice, { type: 'triangle', fromHz: 520, toHz: 480, seconds: 0.5, gain: 0.5 });
    tone(voice, { fromHz: 1240, toHz: 1190, seconds: 0.35, gain: 0.25 });
  });
}

/** The net and a short tune for a goal, a longer one for the target, a low sigh for a miss. */
export function playEnding(audio: AudioEngine, points: number): void {
  audio.play({ sound: 'ball-end', gain: 0.35 }, voice => {
    if (!points) return tone(voice, { type: 'triangle', fromHz: 260, toHz: 170, seconds: 0.35, gain: 0.5 }); // prettier-ignore
    noiseBurst(voice, { filter: 'bandpass', fromHz: 2600, toHz: 900, seconds: 0.25, gain: 0.4 });
    const tune = points > 1 ? [523, 659, 784, 1047] : [523, 784];
    tune.forEach(
      (hz, i) =>
      tone(voice, { type: 'triangle', fromHz: hz, toHz: hz, seconds: 0.2, gain: 0.5, at: 0.1 + i * 0.11 }), // prettier-ignore
    );
  });
}
