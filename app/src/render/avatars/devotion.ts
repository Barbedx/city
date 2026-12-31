// Hand paths in fractions of standing height; +x is the person's left. Wrist IK handles the
// different lengths of children's and adults' arms. Both hands lift the cloth, then tie it.
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { CrowdPose } from './crowd-pose';
import type { HandTarget } from './reach';
import type { PlayerBody } from './player-wardrobe';

type Key = readonly [seconds: number, x: number, y: number, z: number];
const COVER: Key[] = [
  [0, 0.055, 0.64, 0.17],
  [0.28, 0.065, 0.69, 0.19],
  [0.58, 0.109, 0.86, 0.19],
  [0.89, 0.096, 1.015, 0.105],
  [1.14, 0.088, 0.965, 0.061],
  [1.39, 0.085, 0.914, 0.076],
  [1.68, 0.036, 0.881, 0.112],
  [1.84, 0.027, 0.867, 0.106],
  [2.03, 0.061, 0.855, 0.104],
  [2.39, 0.085, 0.698, 0.15],
];
// Orthodox order: forehead, abdomen, right shoulder, left shoulder. A small bow follows.
const CROSS: Key[] = [
  [0, -0.105, 0.72, 0.16],
  [0.42, 0, 0.944, 0.103],
  [0.57, 0, 0.944, 0.103],
  [1.02, 0, 0.624, 0.145],
  [1.17, 0, 0.624, 0.145],
  [1.51, -0.109, 0.81, 0.106],
  [1.66, -0.109, 0.81, 0.106],
  [2.09, 0.095, 0.81, 0.106],
  [2.23, 0.095, 0.81, 0.106],
  [2.58, -0.06, 0.685, 0.158],
];
export const COVER_S = 2.44;
export const CROSS_S = 3.22;
export const needsScarf = (body: PlayerBody) =>
  body === 'woman' || body === 'girl13' || body === 'girl';
// Keep the hair until the fabric has passed over the crown.
export function scarfStage(time: number | null) {
  if (time === null || time < 0.23) return false;
  return time < 1.1 ? 'lifting' : true;
}

const ease = (start: number, end: number, t: number) => {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
};

// Last three components of the LOD texel: open ends, vertical lift and forward travel.
export function scarfDrape(out: Float32Array, at: number, time: number | null) {
  if (time === null || time < 0.23 || time >= 1.85) {
    out.fill(0, at, at + 3);
    return;
  }
  const t = time;
  const grip = hand(COVER, t, 1);
  const loose = 1 - ease(1.23, 1.78, t);
  const carried = 1 - ease(0.85, 1.19, t);
  out[at] = loose;
  out[at + 1] =
    ((grip?.y ?? 0) - 0.974) * carried + 0.014 * (ease(0.84, 1.06, t) - ease(1.06, 1.32, t));
  out[at + 2] = ((grip?.z ?? 0) - 0.018) * carried;
}

function hand(keys: Key[], t: number, h: number, left = false): HandTarget | undefined {
  if (t <= 0 || t >= keys.at(-1)![0]) return;
  const i = keys.findIndex(k => k[0] >= t);
  const a = keys[i - 1]!,
    b = keys[i]!;
  const u = (t - a[0]) / (b[0] - a[0]);
  const value = (at: 1 | 2 | 3) => {
    const d = b[at] - a[at];
    const smooth = d * u * u * (3 - 2 * u);
    if (keys !== COVER) return h * (a[at] + smooth);
    // Continuous velocity through the lift; slow only at the knot and release.
    const prev = keys[i - 2] ?? a,
      next = keys[i + 1] ?? b;
    const m = (b[at] - prev[at]) / (b[0] - prev[0]);
    const n = (next[at] - a[at]) / (next[0] - a[0]);
    return h * (a[at] + smooth + (b[0] - a[0]) * u * (1 - u) * ((1 - u) * m - u * n));
  };
  return {
    left,
    exact: keys === COVER,
    x: value(1) * (keys === COVER && !left ? -1 : 1),
    y: value(2),
    z: value(3),
    weight: Math.min(1, t / 0.3, (keys.at(-1)![0] - t) / 0.28),
  };
}

export function pray(pose: CrowdPose, height: number, time: number, scarf = false): void {
  const t = time - (scarf ? COVER_S : 0);
  pose.target = t < 0 ? hand(COVER, time, height) : hand(CROSS, t, height);
  pose.secondTarget = t < 0 ? hand(COVER, time, height, true) : undefined;
  if (t < 0) {
    // The clip leaves idle fingers pointing down. Turn both palms in towards the edge,
    // then roll them under the chin as the loose ends meet.
    const tie = ease(1.08, 1.64, time);
    const lifting = 1 - ease(0.84, 1.14, time);
    for (const palm of [pose.target, pose.secondTarget]) {
      if (!palm) continue;
      const side = palm.left ? 1 : -1;
      palm.x += side * height * (0.022 - 0.038 * lifting);
      palm.y -= height * (0.027 - 0.012 * tie + 0.049 * lifting);
      palm.z += height * (0.009 - 0.014 * tie + 0.011 * lifting);
      palm.grip = Quaternion.RotationYawPitchRoll(
        -side * (1.92 + 0.38 * tie),
        -1.59 + 0.44 * tie,
        0,
      );
    }
    const nod = ease(0.38, 0.99, time) - ease(1.14, 1.71, time);
    pose.lookPitch += 0.16 * nod;
    pose.stoop += 0.045 * nod;
    if (pose.secondTarget) {
      const tuck = ease(1.37, 1.75, time) - ease(1.85, 2.09, time);
      pose.secondTarget.y += 0.02 * height * tuck;
      pose.secondTarget.z -= 0.013 * height * tuck;
    }
  }
  const bow = Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 2.38) / (CROSS_S - 2.38))));
  pose.stoop += 0.17 * bow;
  pose.lookPitch += 0.24 * bow;
}

// Wrist path relative to the feet. The rim and the neighbouring flames are at fixed heights.
export function offerCandle(pose: CrowdPose, height: number, t: number) {
  const ease = (start: number, end: number) => {
    const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
    return x * x * (3 - 2 * x);
  };
  const lift = ease(0.72, 1.68),
    reach = ease(1.43, 2.18),
    lower = ease(2.77, 3.45),
    release = ease(3.57, 4.34);
  const bow = Math.sin(Math.PI * ease(4.18, 5.86));
  const weight = ease(0.32, 0.92) * (1 - ease(4.32, 5.95));
  const y0 = height * 0.61;
  pose.target = {
    left: false,
    weight,
    x: -0.116,
    y: y0 + (1.26 - y0) * (lift - release) + 0.08 * (ease(2.43, 2.77) - lower),
    z: 0.16 + 0.27 * (reach - release) - 0.105 * (ease(1.55, 2.14) - ease(2.42, 2.86)),
  };
  pose.secondTarget = { left: true, weight, x: 0.07, y: height * 0.63, z: 0.154 };
  pose.stoop += 0.09 * (reach - release) + 0.24 * bow;
  pose.lookPitch += 0.18 * weight + 0.18 * bow;
}
