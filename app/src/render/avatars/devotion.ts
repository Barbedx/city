// Hand paths in fractions of standing height; +x is the person's left. Wrist IK handles the
// different lengths of children's and adults' arms. Both hands lift the cloth, then tie it.
import type { CrowdPose } from './crowd-pose';
import type { HandTarget } from './reach';
import type { PlayerBody } from './player-wardrobe';

type Key = readonly [seconds: number, x: number, y: number, z: number];
const COVER: Key[] = [
  [0, 0.07, 0.68, 0.21],
  [0.44, 0.1, 0.83, 0.18],
  [0.84, 0.082, 0.98, 0.055],
  [1.12, 0.075, 0.91, 0.04],
  [1.58, 0.024, 0.82, 0.11],
  [1.92, 0.065, 0.71, 0.16],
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
export const COVER_S = 2.08;
export const CROSS_S = 3.22;
export const needsScarf = (body: PlayerBody) =>
  body === 'woman' || body === 'girl13' || body === 'girl';
export const covered = (time: number | null) => time !== null && time >= 0.81;

function hand(keys: Key[], t: number, h: number, left = false): HandTarget | undefined {
  if (t <= 0 || t >= keys.at(-1)![0]) return;
  const i = keys.findIndex(k => k[0] >= t);
  const a = keys[i - 1]!,
    b = keys[i]!;
  const u = (t - a[0]) / (b[0] - a[0]);
  const value = (at: 1 | 2 | 3) => h * (a[at] + (b[at] - a[at]) * u * u * (3 - 2 * u));
  return {
    left,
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
