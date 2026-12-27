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

// The sidelight behind the front wing has to meet the headlight bezel at
// the same rake and follow the fender onto the side of the car.
const CORNER: readonly [Point, Point][] = [
  [
    [0.683, 0.577, -2.25],
    [0.698, 0.705, -2.19],
  ],
  [
    [0.733, 0.575, -2.232],
    [0.753, 0.711, -2.162],
  ],
  [
    [0.779, 0.578, -2.18],
    [0.793, 0.718, -2.109],
  ],
  [
    [0.823, 0.58, -2.125],
    [0.832, 0.728, -2.044],
  ],
  [
    [0.853, 0.622, -2.028],
    [0.856, 0.731, -1.978],
  ],
];

export function cornerLights(mesh: Fittings) {
  for (const s of [-1, 1]) {
    const p = (i: number, v: number, h: number): Point => {
      const [a, b] = CORNER[i]!;
      return [
        s * (a[0] + (b[0] - a[0]) * v + h),
        a[1] + (b[1] - a[1]) * v,
        a[2] + (b[2] - a[2]) * v - h,
      ];
    };
    for (let i = 0; i < CORNER.length - 1; i++) {
      const l = s > 0 ? i + 1 : i,
        r = s > 0 ? i : i + 1;
      const stripe = (a: number, b: number, h: number, part: PartClass, rgb: number) => {
        mesh.face(part, rgb, p(l, a, h), p(r, a, h), p(r, b, h), p(l, b, h));
      };
      stripe(0, 1, 0, 'trim', 0x12161a);
      stripe(0.05, 0.94, 0.002, 'gloss', 0x434e55);
      stripe(0.83, 0.91, 0.003, 'chrome', 0xadb8be);
      if (i > 1) stripe(0.16, 0.77, 0.004, 'frontLamp', 0xdf6509);
      if (i === 1) stripe(0.17, 0.74, 0.003, 'chrome', 0x45535e);
      if (i > 0) stripe(0.1, 0.15, 0.004, 'chrome', 0x8a989c);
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
