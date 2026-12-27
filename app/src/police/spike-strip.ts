// Front right, front left, rear right and rear left, matching WHEEL_CODE. Each contact
// sweeps a tyre between successive poses, including while steering or reversing.
import { STRIP_HALF_M, type StripSite, type StripPose } from './spike-site';

type Wheel = { x: number; z: number; width: number };
export type Axles = readonly [Wheel, Wheel];
export const SERVICE_S = 6;
export const STILL_MPS = 0.48;
export const OPEN_S = 0.64;
export const REMOVE_S = 0.47;
const BAND_HALF_M = 0.088;
const ON_GROUND_M = 0.5;
const MAX_STEP_M = 11;

export function stripContact(
  strip: StripSite,
  prev: StripPose,
  now: StripPose,
  wheels: Axles,
): number {
  if ((prev.x - now.x) ** 2 + (prev.z - now.z) ** 2 > MAX_STEP_M ** 2) return 0;
  const c = Math.cos(strip.yaw),
    s = Math.sin(strip.yaw);
  const px = prev.x - strip.x,
    pz = prev.z - strip.z,
    nx = now.x - strip.x,
    nz = now.z - strip.z;
  const ca = Math.cos(prev.yaw - strip.yaw),
    sa = Math.sin(prev.yaw - strip.yaw);
  const cb = Math.cos(now.yaw - strip.yaw),
    sb = Math.sin(now.yaw - strip.yaw);
  let mask = 0;
  for (let bit = 0; bit < 4; bit++) {
    const wheel = wheels[bit >> 1]!;
    const x = bit & 1 ? -wheel.x : wheel.x,
      z = wheel.z;
    const start = px * s + pz * c - sa * x + ca * z;
    const end = nx * s + nz * c - sb * x + cb * z;
    if (Math.min(start, end) > BAND_HALF_M || Math.max(start, end) < -BAND_HALF_M) continue;
    const u = start === end ? 1 : Math.max(0, Math.min(1, start / (start - end)));
    const left = px * c - pz * s + ca * x + sa * z;
    const right = nx * c - nz * s + cb * x + sb * z;
    const at = left + u * (right - left);
    if (Math.abs(at) > STRIP_HALF_M + wheel.width / 2) continue;
    const y = prev.y + u * (now.y - prev.y);
    if (Math.abs(y - (strip.y + strip.grade * at)) <= ON_GROUND_M) mask |= 1 << bit;
  }
  return mask;
}

export function flatCount(mask: number) {
  return (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);
}

export interface Tyres {
  mask: number;
  stopped: number;
}
/** Changing cars cannot repair the tyres. Hold still for a continuous stop. */
export function serviceTyres(tyres: Tyres, speed: number, dt: number) {
  if (!tyres.mask) return false;
  tyres.stopped = Math.abs(speed) < STILL_MPS ? tyres.stopped + dt : 0;
  if (tyres.stopped < SERVICE_S) return false;
  tyres.mask = 0;
  tyres.stopped = 0;
  return true;
}
