// What a drift leaves behind: rubber on the road, smoke from the rear tyres and their squeal.
// One mesh for all marks and one for all smoke, both with fixed buffers: nothing is allocated while
// driving, and both leave the scene when there is nothing to show.
import type { Scene } from '@babylonjs/core/scene';
import type { AudioEngine } from '../audio/engine';
import { noiseBurst } from '../audio/synth';
import type { DriveMotion } from './drive';
import { weatherNow } from '../weather/state';
import { seasonNow } from '../season/state';
import type { WheelSpec } from '../traffic/car-wheels';
import { createMarks } from './tyre-marks';
import { createPuffs, type PuffLook } from './puffs';

/** Rear tyre contacts of the player's car in its own axes, m. */
type RearTyre = Pick<WheelSpec, 'x' | 'z' | 'width'>;
const STANDARD_TYRE: RearTyre = { x: 0.78, z: 1.35, width: 0.22 };
const MARK_ALPHA = 0.6;
const SNOW_TRACK_ALPHA = 0.18;

const TYRE_SMOKE: PuffLook = {
  color: [0.86, 0.87, 0.88],
  lifeS: 0.9,
  fromM: 0.35,
  toM: 1.7,
  alpha: 0.32,
  riseMps: 0.4,
};
const ROAD_SPRAY: PuffLook = {
  color: [0.76, 0.82, 0.88],
  lifeS: 0.43,
  fromM: 0.14,
  toM: 0.7,
  alpha: 0.34,
  riseMps: 0.08,
};
const SNOW_DUST: PuffLook = {
  color: [0.9, 0.95, 1],
  lifeS: 0.62,
  fromM: 0.2,
  toM: 0.93,
  alpha: 0.52,
  riseMps: 0.15,
};
const PUFFS_PER_S = 22;
const SPRAY_START_MPS = 5;
const SPRAY_FULL_MPS = 19;
const SPRAY_SPREAD_MPS = 1.2;
const SPRAY_BACK_MPS = 2;

function lit(look: PuffLook, light: number): PuffLook {
  const [r, g, b] = look.color;
  return { ...look, color: [r * light, g * light, b * light] };
}

/** Sideways speed at which the tyres smoke and squeal fully, m/s. */
const FULL_SCRUB_MPS = 7;
const MIN_SCRUB = 0.15;
const SQUEAL_EVERY_S = 0.13;
const SQUEAL_GAIN = 0.16;
/** Front tyres pushed wide are heard quieter than a drift, and at speed only. */
const PLOUGH_SQUEAL = 0.6;
const PLOUGH_FROM_MPS = 7;

/** 0…1: how hard the rear tyres rub over the road. */
export function tyreScrub({ slide, travel, slipAngle }: DriveMotion): number {
  const scrub = (slide * travel * Math.abs(Math.sin(slipAngle))) / FULL_SCRUB_MPS;
  return scrub < MIN_SCRUB ? 0 : Math.min(1, scrub);
}

export interface DriftEffects {
  /** A change of car fits the actual wheel positions and breaks the old tracks. */
  fit(rear: RearTyre): void;
  update(
    dt: number,
    pose: { x: number; y: number; z: number; yaw: number },
    motion: DriveMotion,
  ): void;
  /** Suspend the live effect while a replay owns the scene. */
  hide(): () => void;
  clear(): void;
  dispose(): void;
}

export interface DriftEffectsOptions {
  audio: Pick<AudioEngine, 'play'>;
  /** Rendered road under a point, or null to use the height of the car. */
  roadAt(x: number, z: number): number | null;
  /** Smoke puffs alive at once: fewer on phones. */
  puffs: number;
  /** 0…1 daylight on the smoke. */
  light: number;
}

export function createDriftEffects(scene: Scene, options: DriftEffectsOptions): DriftEffects {
  const marks = createMarks(scene, options.roadAt);
  const smoke = createPuffs(scene, 'drift/smoke', options.puffs);
  // Compiled now, not in the middle of the first drift.
  for (const { mesh, material } of [marks, smoke]) material.forceCompilation(mesh);
  const dry = lit(TYRE_SMOKE, options.light);
  const spray = lit(ROAD_SPRAY, options.light);
  const powder = lit(SNOW_DUST, options.light);
  let wheel = STANDARD_TYRE;
  let nextTyre = 0;
  let owedPuffs = 0;
  let squealIn = 0;

  const squeal = (level: number): void => {
    options.audio.play({ sound: 'tyre-squeal', gain: level * SQUEAL_GAIN }, voice => {
      const pitch = 900 + 250 * level + 120 * Math.random();
      noiseBurst(voice, {
        filter: 'bandpass',
        fromHz: pitch,
        toHz: pitch * 0.9,
        q: 9,
        seconds: SQUEAL_EVERY_S * 2.2,
        gain: 1,
      });
    });
  };

  return {
    fit(rear) {
      wheel = rear;
      marks.lift();
      owedPuffs = 0;
    },
    update(dt, { x, y, z, yaw }, motion) {
      const travel = motion.grounded === false ? 0 : motion.travel;
      const winter = seasonNow.winter;
      const wet = weatherNow.wet;
      const scrub = travel > 0 ? tyreScrub(motion) : 0;
      const rubber = winter ? 0 : scrub * (1 - wet);
      const mark = winter && travel > 0 ? SNOW_TRACK_ALPHA * (1 + scrub) : MARK_ALPHA * rubber;
      const speed = Math.max(
        0,
        Math.min(1, (travel - SPRAY_START_MPS) / (SPRAY_FULL_MPS - SPRAY_START_MPS)),
      );
      const mist = winter ? speed : speed * wet;
      const strength = Math.max(mist, rubber);
      if (!mark) marks.lift();
      // Share a single emission budget, alternating the first tyre when a frame gets one puff.
      owedPuffs = strength > 0 ? owedPuffs + PUFFS_PER_S * strength * dt : 0;
      const count = Math.min(2, Math.floor(owedPuffs));
      owedPuffs %= 1;
      if (mark || count) {
        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);
        const puff = winter ? powder : mist > rubber ? spray : dry;
        const back = (motion.forward ?? travel) < 0 ? -SPRAY_BACK_MPS : SPRAY_BACK_MPS;
        let drawn = false;
        for (let tyre = 0; tyre < 2; tyre++) {
          const side = tyre === 0 ? -1 : 1;
          // Nose at −z: right = (cos, −sin), back = (sin, cos).
          const wx = x + cos * side * wheel.x + sin * wheel.z;
          const wz = z - sin * side * wheel.x + cos * wheel.z;
          if (mark && marks.draw(tyre, wx, y, wz, mark, wheel.width)) drawn = true;
          if (count === 2 || (count === 1 && tyre === nextTyre)) {
            const out = puff === dry ? 0 : side * SPRAY_SPREAD_MPS;
            const along = puff === dry ? 0 : back;
            smoke.emit(
              puff,
              wx,
              y,
              wz,
              cos * out + sin * along + Math.random() - 0.5,
              -sin * out + cos * along + Math.random() - 0.5,
              strength,
            );
          }
        }
        if (count === 1) nextTyre = 1 - nextTyre;
        if (drawn) marks.flush(x, z);
      }
      marks.show(x, z);
      smoke.update(dt);
      squealIn -= dt;
      const pushed = winter || travel < PLOUGH_FROM_MPS ? 0 : (motion.plough ?? 0) * (1 - wet);
      const cry = Math.max(rubber, pushed * PLOUGH_SQUEAL);
      if (cry > MIN_SCRUB && squealIn <= 0) {
        squealIn = SQUEAL_EVERY_S;
        squeal(cry);
      }
    },
    hide() {
      const showing = [marks.mesh, smoke.mesh].filter(mesh => mesh.isEnabled());
      for (const mesh of showing) mesh.setEnabled(false);
      return () => {
        for (const mesh of showing) if (!mesh.isDisposed()) mesh.setEnabled(true);
      };
    },
    clear() {
      smoke.clear();
      marks.clear();
      nextTyre = owedPuffs = squealIn = 0;
    },
    dispose() {
      for (const { mesh, material } of [marks, smoke]) {
        mesh.dispose();
        material.dispose(false, true);
      }
    },
  };
}
