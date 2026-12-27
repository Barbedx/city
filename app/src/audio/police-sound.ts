// One shot per attack. Loading a cue cannot play it late or leave it ringing
// through the next chase. The shared engine owns the nodes and the mute switch.
import type { Weapon } from '../police/armed';
import type { AudioEngine } from './engine';
import { noiseBurst, tone, type Voice } from './synth';

const PATROL = '/assets/effects/patrol.wav';
const DISTANCE_M = 18;
const MAX_PAN = 0.82;
const CABIN_GAIN = 0.54;
const CABIN_HZ = 1720;
const AIR_HZ = 13500;
const AIR_RANGE_M = 23;
const VARIATIONS = [0.99, 1.015, 1.022, 0.977] as const;
type Point = { x: number; z: number };
type Output = Pick<AudioEngine, 'sample' | 'play' | 'muted' | 'volume'>;

/** Pan by the camera's right vector, including when looking over a shoulder. */
export function shotMix(
  from: Point,
  ear: Point,
  right: ArrayLike<number> | undefined,
  inside: boolean,
) {
  const dx = from.x - ear.x,
    dz = from.z - ear.z;
  const distance = Math.hypot(dx, dz);
  const position = right ? (dx * right[0]! + dz * right[2]!) / Math.max(1, distance) : 0;
  return {
    gain: (inside ? CABIN_GAIN : 1) / (1 + distance / DISTANCE_M),
    pan: MAX_PAN * Math.max(-1, Math.min(1, position)),
    hz: inside ? CABIN_HZ : AIR_HZ / (1 + distance / AIR_RANGE_M),
  };
}

function effect(v: Voice, weapon: Weapon) {
  if (weapon === 'baton') {
    noiseBurst(v, { filter: 'bandpass', fromHz: 1300, toHz: 180, seconds: 0.19, gain: 0.81 });
    tone(v, { fromHz: 126, toHz: 48, at: 0.017, seconds: 0.092, gain: 0.25 });
  } else if (weapon === 'taser') {
    // A snap followed by short discharges rather than a sustained buzzer.
    noiseBurst(v, { filter: 'highpass', fromHz: 1700, toHz: 6200, seconds: 0.064, gain: 0.36 });
    for (let i = 0; i < 5; i++) {
      const at = i * 0.047;
      tone(v, { type: 'triangle', at, fromHz: 2130, toHz: 470, seconds: 0.046, gain: 0.31 });
      noiseBurst(v, {
        filter: 'bandpass',
        at,
        fromHz: 4800,
        toHz: 1850,
        seconds: 0.036,
        gain: 0.54,
      });
    }
  } else {
    // Immediate transient, low body and short reflections on a cold/offline load.
    noiseBurst(v, { filter: 'lowpass', fromHz: 12200, toHz: 1350, seconds: 0.087, gain: 0.74 });
    tone(v, { fromHz: 179, toHz: 53, seconds: 0.157, gain: 0.36 });
    noiseBurst(v, {
      filter: 'lowpass',
      at: 0.046,
      fromHz: 3550,
      toHz: 380,
      seconds: 0.26,
      gain: 0.39,
    });
    noiseBurst(v, {
      filter: 'bandpass',
      at: 0.114,
      fromHz: 1820,
      toHz: 238,
      seconds: 0.44,
      gain: 0.21,
    });
  }
}

export function createPoliceSound(audio: Output) {
  let buffer: AudioBuffer | undefined;
  let turn = 0;
  function prepare() {
    return (buffer ??= audio.sample(PATROL));
  }
  return {
    prepare,
    play(weapon: Weapon, from: Point, ear: Point, right?: ArrayLike<number>, inside = false) {
      if (audio.muted || audio.volume === 0) return;
      const mix = shotMix(from, ear, right, inside);
      const clip = weapon === 'pistol' ? prepare() : undefined;
      const gain = mix.gain * (weapon === 'pistol' ? 0.65 : 0.52);
      audio.play({ sound: 'police-' + weapon, gain }, voice => {
        const { ctx, out, t } = voice;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = Math.min(mix.hz, ctx.sampleRate * 0.45);
        filter.Q.value = -2;
        if (typeof ctx.createStereoPanner === 'function') {
          const node = ctx.createStereoPanner();
          node.pan.value = mix.pan;
          filter.connect(node).connect(out);
        } else filter.connect(out);
        if (!clip) return effect({ ...voice, out: filter }, weapon);
        const src = ctx.createBufferSource();
        src.buffer = clip;
        // Both takes have the same frame count even after browser resampling.
        const seconds = clip.duration / 2;
        src.playbackRate.value = VARIATIONS[turn % VARIATIONS.length]!;
        src.connect(filter);
        src.start(t, (turn % 2) * seconds, seconds);
        turn = (turn + 1) % VARIATIONS.length;
      });
    },
  };
}
