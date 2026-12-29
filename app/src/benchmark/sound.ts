import type { AudioEngine } from '../audio/engine';
import { createMotorSound } from '../audio/street';
import { noiseBurst, tone, type Voice } from '../audio/synth';
import type { Point } from './course';
import { drift, heroMetres, IMPACT_S, smooth } from './stunts';

type Ear = { at: Point; right: ArrayLike<number> };
const SOUND_MPS = 343;
// A long electronic wail, answered by a faster, differently tuned yelp.
// Change cadence at a trough so switching modes doesn't restart the waveform.
export function sirenHz(t: number, second: boolean) {
  const phase = second
    ? t * 1.82
    : t < 12
      ? t / 4
      : t < 18
        ? 3 + (t - 12) * 1.5
        : 12 + (t - 18) / 3;
  const u = phase - Math.floor(phase),
    peak = second ? 0.34 : 0.46;
  const sweep = u < peak ? u / peak : (1 - u) / (1 - peak);
  return (second ? 680 : 585) * Math.pow(second ? 2.18 : 2.36, smooth(sweep, 0, 1));
}
function horn({ ctx, t, out }: Voice) {
  const driver = ctx.createOscillator(),
    filter = ctx.createBiquadFilter();
  const level = ctx.createGain(),
    pan = ctx.createStereoPanner();
  // A compressed horn has pronounced odd harmonics and a little even distortion.
  const partials = new Float32Array([0, 1, 0.21, 0.46, 0.08, 0.24, 0.04, 0.1, 0.02, 0.05]);
  driver.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length), partials));
  filter.type = 'lowpass';
  filter.Q.value = -1;
  level.gain.value = 0;
  driver.connect(filter).connect(level).connect(pan).connect(out);
  // A single short, quieter return from the opposite row of buildings.
  const bounce = ctx.createDelay(0.1),
    reflection = ctx.createGain();
  bounce.delayTime.value = 0.078;
  reflection.gain.value = 0.21;
  level.connect(bounce).connect(reflection).connect(out);
  driver.start(t);
  let last = 0;
  return {
    mix(hz: number, from: Point, ear: Ear, dt: number, gain: number) {
      const dx = from.x - ear.at.x,
        dz = from.z - ear.at.z;
      const d = Math.max(1, Math.hypot(dx, dz, from.y - ear.at.y));
      const radial = last && dt > 0 ? (d - last) / dt : 0;
      last = d;
      // A hard cut is not motion at hundreds of metres per second.
      const doppler = SOUND_MPS / (SOUND_MPS + (Math.abs(radial) < 55 ? radial : 0));
      const now = ctx.currentTime;
      driver.frequency.setTargetAtTime(hz * doppler, now, 0.016);
      filter.frequency.setTargetAtTime(8400 / (1 + d / 19), now, 0.04);
      level.gain.setTargetAtTime(gain / (1 + d / 11), now, 0.04);
      pan.pan.setTargetAtTime((0.87 * (dx * ear.right[0]! + dz * ear.right[2]!)) / d, now, 0.035);
    },
    stop() {
      level.gain.setTargetAtTime(0, ctx.currentTime, 0.013);
      driver.stop(ctx.currentTime + 0.08);
    },
  };
}
function squeal({ ctx, noise, t, out }: Voice) {
  const hiss = ctx.createBufferSource(),
    rubber = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  hiss.buffer = noise;
  hiss.loop = true;
  rubber.type = 'bandpass';
  rubber.Q.value = 12;
  gain.gain.value = 0;
  hiss.connect(rubber).connect(gain).connect(out);
  hiss.start(t);
  return {
    mix(time: number, slip: number) {
      rubber.frequency.setTargetAtTime(
        870 + slip * 510 + 71 * Math.sin(time * 37),
        ctx.currentTime,
        0.02,
      );
      gain.gain.setTargetAtTime(slip, ctx.currentTime, 0.045);
    },
    stop() {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      hiss.stop(ctx.currentTime + 0.1);
    },
  };
}
export function pursuitSound(audio: AudioEngine) {
  const horns = new Map<number, ReturnType<typeof horn>>();
  const motor = createMotorSound(audio);
  let skid: ReturnType<typeof squeal> | undefined;
  let last = 0;
  function stop() {
    for (const h of horns.values()) h.stop();
    horns.clear();
    skid?.stop();
    skid = undefined;
  }
  return {
    stop,
    update(t: number, dt: number, ear: Ear, cars: Point[]) {
      const prev = last;
      last = t;
      if (audio.worldMuted || audio.muted || !audio.running) return stop();
      const ramp = smooth(t, 23.7, 24.6) * (1 - smooth(t, 26.2, 26.55));
      const speed = (heroMetres(t) - heroMetres(t - 0.01)) * 100;
      const slip = Math.min(1, Math.abs(drift(t)) * 2.3);
      motor(dt, speed, slip > 0.3 ? 1 : speed < 17 ? 0.24 : 0.85, 1400, false, 'jetta');
      cars.forEach((car, i) => {
        if (!i && t >= IMPACT_S) {
          horns.get(i)?.stop();
          horns.delete(i);
          return;
        }
        if (!horns.has(i))
          audio.play({ sound: 'patrol-siren', gain: i ? 0.062 : 0.094 }, v =>
            horns.set(i, horn(v)),
          );
        horns.get(i)?.mix(sirenHz(t, i > 0) * (1 - ramp * 0.35), car, ear, dt, 1 - ramp * 0.72);
      });
      if (!skid)
        audio.play({ sound: 'tyre-slide', gain: 0.86 }, v => {
          skid = squeal(v);
        });
      skid?.mix(t, Math.max(slip, t >= IMPACT_S ? 1 - smooth(t, 26.9, 28) : 0));
      if (prev < 24.45 && t >= 24.45)
        audio.play({ sound: 'tank-pass' }, v => {
          noiseBurst(v, { filter: 'lowpass', fromHz: 2400, toHz: 170, seconds: 1.6, gain: 0.58 });
          tone(v, { fromHz: 99, toHz: 36, seconds: 1.4, gain: 0.32 });
        });
    },
  };
}
