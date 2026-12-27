// A rear-facing, right-handed camera for each piece of glass. The projected
// image is flipped horizontally when sampled, so a car on the left stays left.
import { sidePlanes, type PageView } from '../city/page-view';
import { visible } from './car-view';
import type { Mirror } from './mirror-fit';

const NEAR_M = 0.18;
const FAR_M = 112;
const SMALL_M = 35;
const MIN_PIXELS = 3;

function rotate(out: Float64Array, m: ArrayLike<number>, x: number, y: number, z: number) {
  for (let i = 0; i < 3; i++) out[i] = x * m[i]! + y * m[4 + i]! + z * m[8 + i]!;
}

/** Centres in world coordinates. */
export function mirrorPosition(out: Float64Array, m: ArrayLike<number>, lens: Mirror) {
  rotate(out, m, lens.x, lens.y, lens.z);
  for (let k = 0; k < 3; k++) out[k] = out[k]! + m[12 + k]!;
}

export function mirrorVisible(view: PageView, at: Float64Array, lens: Mirror): boolean {
  const dz = Math.abs(lens.rake) * lens.halfWidth + Math.abs(lens.slope) * lens.halfHeight;
  const radius = Math.hypot(lens.halfWidth, lens.halfHeight, dz);
  return visible(view, at[0]!, at[1]!, at[2]!, radius);
}

export function aimMirror(view: PageView, m: ArrayLike<number>, lens: Mirror) {
  mirrorPosition(view.eye, m, lens);
  const { yaw, down } = lens;
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    pitch = Math.sin(down),
    flat = Math.cos(down);
  rotate(view.forward, m, s * flat, -pitch, c * flat);
  rotate(view.right, m, -c, 0, s);
  rotate(view.up, m, s * pitch, flat, c * pitch);
  const sx = 1 / Math.tan(lens.horizontal / 2);
  const sy = (sx * lens.halfWidth) / lens.halfHeight;
  const span = FAR_M - NEAR_M;
  const a = view.viewProjection,
    b = view.fromClip;
  for (let i = 0; i < 3; i++) {
    a[4 * i] = view.right[i]! * sx;
    a[4 * i + 1] = view.up[i]! * sy;
    a[4 * i + 2] = (view.forward[i]! * (FAR_M + NEAR_M)) / span;
    a[4 * i + 3] = view.forward[i]!;
    b[i] = view.right[i]! / sx;
    b[4 + i] = view.up[i]! / sy;
    b[12 + i] = view.forward[i]!;
  }
  a[14] = (-2 * NEAR_M * FAR_M) / span;
  b[15] = 1;
  view.smallReach = SMALL_M;
  const pixels = (sy * lens.height) / 2;
  view.reachPerMetre = pixels / MIN_PIXELS;
  view.depthPerPixel = (2 * NEAR_M * FAR_M) / span / pixels;
  sidePlanes(a, view.eye, view.planes);
}
