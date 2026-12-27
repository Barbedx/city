// Modal spring model for cloth hems and hair tips. Coordinates are avatar-local, +Z forward.
import settings from './quality.generated.js';

export const QUALITY_PROFILES = settings.avatars;
export const GENERATED_LEVELS = settings.presets;
export const DEFAULT_QUALITY = settings.defaultAvatar;

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const unit = (n) => clamp(n, 0, 1);
const smooth = (t) => t * t * (3 - 2 * t);
const opposite = { x: 0, y: 1, z: 2 };

export function motionQuality(name) {
  if (!Object.hasOwn(QUALITY_PROFILES, name)) throw new RangeError('Unknown avatar quality: ' + name);
  return QUALITY_PROFILES[name];
}

/** Attachment fields used by both the live morphs and the lower-level exporter. */
export function motionField(slot, item, material, positions, uv, height) {
  const spec = Object.hasOwn(settings.flex, item) && settings.flex[item];
  const hair = slot === 'hair';
  if (!spec || (hair ? material !== 'hair' || !uv?.length : spec.pin === undefined)) return null;
  const cloth = slot.replace(/^print(?:back)?_/, '');
  if (!hair && !['top', 'bottom', 'outer', 'neck', 'back'].includes(cloth)) return null;
  const range = (height / 1.75) * spec.excursion;
  const flex = (i) => {
    const t = hair ? 1 - uv[i * 2 + 1] : (spec.pin - positions[i * 3 + 1] / height) / (spec.pin - spec.end);
    return smooth(unit(t));
  };
  return { group: hair ? 'hair' : 'cloth', range, flex };
}

/** One or two coupled bands per material, with anchored roots and bounded tip excursion. */
export function createSecondaryMotion(quality) {
  const profile = motionQuality(quality);
  const bands = profile.bands;
  const names = ['cloth', 'hair'];
  const state = Object.fromEntries(
    names.map((kind) => [
      kind,
      {
        pose: new Float32Array(3 * bands),
        speed: new Float32Array(3 * bands),
        last: new Float32Array(3),
        acceleration: new Float32Array(3),
        ready: false,
      },
    ]),
  );
  return {
    state,
    reset() {
      for (const kind of names) {
        const q = state[kind];
        q.pose.fill(0);
        q.speed.fill(0);
        q.last.fill(0);
        q.acceleration.fill(0);
        q.ready = false;
      }
    },
    step(dt, velocity, wind = [0, 0, 0], turn = 0, heightScale = 1) {
      if (!bands || !(dt > 0) || dt > 0.1) return;
      const steps = Math.max(1, Math.ceil(profile.stepHz * dt));
      for (const kind of names) {
        const q = state[kind],
          tuning = settings.physics[kind],
          v = velocity[kind];
        for (let axis = 0; axis < 3; axis++) {
          const current = v[axis] / heightScale;
          const dv = q.ready ? clamp((current - q.last[axis]) / dt, -12, 12) : 0;
          q.last[axis] = current;
          q.acceleration[axis] += (dv - q.acceleration[axis]) * Math.min(1, dt * 18);
          if (!profile.vertical && axis === 1) continue;
          const air = clamp(wind[axis] - current + (axis === 0 ? turn : 0), -9, 9);
          const drive = clamp(tuning.drag * air - tuning.accel * q.acceleration[axis], -0.86, 0.86);
          for (let step = 0; step < steps; step++) {
            const h = dt / steps;
            for (let b = 0; b < bands; b++) {
              const i = b * 3 + axis;
              const spring = tuning.stiffness * (b ? 0.63 : 1);
              const coupled = bands === 2 ? q.pose[(1 - b) * 3 + axis] - q.pose[i] : 0;
              q.speed[i] +=
                (spring * (drive * (bands === 2 && b === 0 ? 0.53 : 1) - q.pose[i]) +
                  tuning.coupling * coupled -
                  tuning.damping * q.speed[i]) *
                h;
              const next = q.pose[i] + q.speed[i] * h;
              q.pose[i] = clamp(next, -1, 1);
              if (next < -1 || next > 1) q.speed[i] = 0;
            }
          }
        }
        q.ready = true;
      }
    },
  };
}

/** Delta vectors are in mesh-local metres. The attached end stays in the skinned pose. */
export function motionTargets(field, positions, profile) {
  const targets = [];
  for (let band = 0; band < profile.bands; band++) {
    for (const direction of profile.vertical ? ['x', 'y', 'z'] : ['x', 'z']) {
      const axis = opposite[direction];
      const deformed = new Float32Array(positions);
      for (let i = 0; i < positions.length / 3; i++) {
        const flex = field.flex(i);
        const share = profile.bands === 1 ? flex : band === 0 ? flex * (1 - flex) : flex * flex;
        deformed[i * 3 + axis] += share * field.range * (axis === 1 ? 0.32 : 1);
      }
      targets.push({ index: band * 3 + axis, positions: deformed });
    }
  }
  return targets;
}
