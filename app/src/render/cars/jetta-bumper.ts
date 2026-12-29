// Sections of the rear valance and the front corner lights, measured on the Mk6 shell in metres.
import type { CarGeometryData } from '../../traffic/car-wheels';
import type { Fittings, Point } from './car-fittings';
import type { PartClass } from '../../traffic/car-parts';

export function rearBumper(mesh: Fittings) {
  for (const s of [-1, 1]) {
    // Reflectors sit in a rubber lip and taper towards the corner.
    const inset = (insetM: number, depth: number, part: PartClass, rgb: number) => {
      const p = (u: number, v: number): Point => {
        const x = 0.536 + 0.171 * u + insetM * (1 - 2 * u);
        const y = 0.401 + 0.004 * u + (0.036 - 0.007 * u) * v + insetM * (1 - 2 * v);
        return [s * x, y, 2.31 + 0.165 * (y - 0.397) - 0.123 * x * x + depth];
      };
      const a = s > 0 ? 0 : 1,
        b = 1 - a;
      mesh.face(part, rgb, p(a, 0), p(b, 0), p(b, 1), p(a, 1));
    };
    inset(0, 0, 'trim', 0x22191a);
    inset(0.004, 0.003, 'gloss', 0x9b0913);
  }
}

// Swept headlamp: the inboard point meets the bottom grille slat. The
// eyebrow and lower LED guide follow different curves around the fender.
const CORNER: readonly [Point, Point][] = [
  [
    [0.413, 0.555, -2.296],
    [0.472, 0.715, -2.213],
  ],
  [
    [0.479, 0.559, -2.284],
    [0.518, 0.716, -2.205],
  ],
  [
    [0.57, 0.564, -2.266],
    [0.575, 0.718, -2.194],
  ],
  [
    [0.683, 0.572, -2.245],
    [0.698, 0.722, -2.17],
  ],
  [
    [0.732, 0.575, -2.232],
    [0.753, 0.726, -2.15],
  ],
  [
    [0.763, 0.581, -2.205],
    [0.789, 0.732, -2.112],
  ],
  [
    [0.795, 0.59, -2.169],
    [0.82, 0.738, -2.076],
  ],
  [
    [0.835, 0.61, -2.104],
    [0.845, 0.74, -2.02],
  ],
  [
    [0.851, 0.655, -2.037],
    [0.85, 0.724, -1.995],
  ],
];

export function cornerLights(mesh: Fittings) {
  for (const s of [-1, 1]) {
    const p = (i: number, v: number, h: number): Point => {
      const [a, b] = CORNER[i]!;
      return [
        s * (a[0] + (b[0] - a[0]) * v + h * 0.35),
        a[1] + (b[1] - a[1]) * v,
        a[2] + (b[2] - a[2]) * v - h,
      ];
    };
    const guide = [0.119, 0.121, 0.126, 0.124, 0.129, 0.21, 0.77, 0.78, 0.79];
    for (let i = 0; i < CORNER.length - 1; i++) {
      const stripe = (a: number, b: number, h: number, part: PartClass, rgb: number, delta = 0) => {
        const l = p(i, a, h),
          r = p(i + 1, a + delta, h),
          u = p(i + 1, b + delta, h),
          v = p(i, b, h);
        if (s < 0) mesh.face(part, rgb, l, r, u, v);
        else mesh.face(part, rgb, r, l, v, u);
      };
      stripe(0, 1, 0, 'trim', 0x0b1017);
      stripe(0.052, 0.945, 0.003, 'gloss', i === 0 ? 0x475663 : 0x1c2734);
      stripe(0.824, 0.916, 0.006, 'chrome', 0x96aabd);
      stripe(0.788, 0.822, 0.006, 'chrome', 0xe9f6ff);
      if (i < 6) {
        const d = guide[i + 1]! - guide[i]!;
        stripe(guide[i]! - 0.041, guide[i]! + 0.066, 0.008, 'chrome', 0xacbfd0, d);
        stripe(guide[i]! - 0.019, guide[i]! + 0.041, 0.009, 'frontLamp', 0xecfaff, d);
      } else {
        stripe(0.19, 0.733, 0.005, 'gloss', 0xb44606);
        stripe(0.23, 0.62, 0.007, 'frontLamp', 0xff910b);
      }
    }
  }
}

// Round the apron on the shell itself. Bring up the low, square ends beside
// the exhaust and carry the bumper crown into the valance. Each duplicate of
// the same point along a UV seam gets the same displacement.
const BOTTOM_M = 0.2;
const LIP_M = 0.38;
const REAR_M = 1.73;
const CORNER_M = 2.07;
const CROWN_M = 0.031;
const RISE_M = 0.096;
export function tuckApron(body: CarGeometryData, originalFloats: number) {
  const p = body.positions;
  for (let k = 0; k < originalFloats; k += 3) {
    const y = p[k + 1]!,
      z = p[k + 2]!;
    if (z < REAR_M || y > 0.47) continue;
    const rear = Math.min(1, (z - REAR_M) / (CORNER_M - REAR_M));
    const roll = Math.max(0, Math.min(1, (LIP_M - y) / (LIP_M - BOTTOM_M)));
    const crown = Math.max(0, 1 - Math.abs(y - LIP_M) / 0.09);
    p[k] = p[k]! * (1 - 0.028 * roll * rear);
    p[k + 1] = y + RISE_M * roll * rear;
    const flat = Math.min(1, Math.max(0, (0.73 - Math.abs(p[k]!)) / 0.17));
    p[k + 2] = z + CROWN_M * crown * rear * flat;
  }
}
