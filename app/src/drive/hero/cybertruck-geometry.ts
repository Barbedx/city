// The angular steel pickup: flat facets only, in the vertex format of the hero cars. Pure, so the
// car worker can make it. Nose at −z, y = 0 on the ground. No logos or lettering.
import { partClassByte, WHEEL_KIND, type PartClass } from '../../traffic/car-parts';
import type { V3 } from './hero-builder';
import { append, type HeroGeometry } from './hero-geometry';
import { buildWheel } from './hero-wheel';

export const CYBERTRUCK_SIZE = { length: 4.9, width: 2.0, height: 1.82 } as const;
export const CYBERTRUCK_WHEEL = { radius: 0.44, width: 0.3 } as const;
export const CYBERTRUCK_AXLES = [-1.62, 1.58] as const;
const TRACK_HALF = 0.86;
export const CYBERTRUCK_REAR_TYRE = {
  x: TRACK_HALF,
  z: CYBERTRUCK_AXLES[1],
  width: CYBERTRUCK_WHEEL.width,
} as const;

type Paint = readonly [part: PartClass, r: number, g: number, b: number];
const STEEL: Paint = ['chrome', 0.69, 0.7, 0.72];
const STEEL_TOP: Paint = ['chrome', 0.56, 0.58, 0.6];
const GLASS: Paint = ['glass', 0.04, 0.06, 0.08];
const BLACK: Paint = ['trim', 0.06, 0.06, 0.065];
const HEADLIGHT: Paint = ['frontLamp', 0.95, 0.97, 1];
const TAILLIGHT: Paint = ['rearLamp', 0.8, 0.05, 0.04];

/** Side view: the roof is one triangle from the nose over the apex to the tail. */
const NOSE = { z: -2.45, y: 1.04 };
const COWL_Z = -1.45;
const APEX = { z: -0.3, y: 1.82 };
const ROOF_END_Z = 0.85;
const TAIL = { z: 2.45, y: 1.24 };
const FLOOR_Y = 0.42;
const HALF = 1.0;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const topY = (z: number): number =>
  z <= APEX.z
    ? mix(NOSE.y, APEX.y, (z - NOSE.z) / (APEX.z - NOSE.z))
    : mix(APEX.y, TAIL.y, (z - APEX.z) / (TAIL.z - APEX.z));
const beltY = (z: number): number => mix(NOSE.y, TAIL.y, (z - NOSE.z) / (TAIL.z - NOSE.z));
const topHalf = (z: number): number => HALF - Math.max(0, topY(z) - beltY(z)) * 0.42;

function body(out: HeroGeometry): void {
  const face = (paint: Paint, ...corners: V3[]): void => {
    if (corners.length === 4) {
      // The roof tapers to a point at the first and last station.
      corners = corners.filter(
        (p, i) => !corners.slice(0, i).some(q => p.every((v, k) => Math.abs(v - q[k]!) < 1e-6)),
      );
    }
    const [a, b, c] = corners as [V3, V3, V3];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n) || 1;
    const [part, r, g, bl] = paint;
    const base = out.positions.length / 3;
    for (const corner of corners) {
      out.positions.push(...corner);
      out.normals.push(n[0]! / length, n[1]! / length, n[2]! / length);
      out.colours.push(
        Math.round(r * 255),
        Math.round(g * 255),
        Math.round(bl * 255),
        partClassByte(part),
      );
      out.wheels.push(0, 0, 0, WHEEL_KIND.none);
    }
    // Clockwise from outside is the front; the corners come counter-clockwise.
    for (let i = 2; i < corners.length; i++) out.indices.push(base, base + i, base + i - 1);
  };
  /** A quad on both sides of the car; corners are given for the left side (−x). */
  const sides = (paint: Paint, ...corners: V3[]): void => {
    face(paint, ...corners);
    face(paint, ...corners.map(([x, y, z]): V3 => [-x, y, z]).reverse());
  };
  const low = (z: number): V3 => [-HALF * 0.94, FLOOR_Y, z];
  const belt = (z: number): V3 => [-HALF, beltY(z), z];
  const top = (z: number): V3 => [-topHalf(z), topY(z), z];
  const mirror = ([x, y, z]: V3): V3 => [-x, y, z];

  const stations = [NOSE.z, COWL_Z, APEX.z, ROOF_END_Z, TAIL.z];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1]!;
    const b = stations[i]!;

    if (i === 1 || i === 4) {
      sides(STEEL, belt(a), belt(b), top(b), top(a));
    } else sides(GLASS, belt(a), belt(b), top(b), top(a));
    // Hood, windshield, glass roof, steel bed cover.
    const roof = i === 2 || i === 3 ? GLASS : STEEL_TOP;
    face(roof, top(a), top(b), mirror(top(b)), mirror(top(a)));
    face(BLACK, low(b), low(a), mirror(low(a)), mirror(low(b)));
  }
  // Cut the side sheet around the tyres. A recessed liner leaves the tread visible.
  const stationsLow: V3[] = [low(NOSE.z)];
  for (const z of CYBERTRUCK_AXLES)
    stationsLow.push(low(z - 0.5), [-0.99, 0.94, z - 0.3], [-0.99, 0.94, z + 0.3], low(z + 0.5));
  stationsLow.push(low(TAIL.z));
  for (let i = 1; i < stationsLow.length; i++) {
    const a = stationsLow[i - 1]!,
      b = stationsLow[i]!;
    sides(STEEL, a, b, belt(b[2]), belt(a[2]));
  }
  // Nose: black bumper, steel band and the light bar across the whole front.
  const front = (y: number, side: number): V3 => [
    side * (0.94 + (0.06 * (y - FLOOR_Y)) / (NOSE.y - FLOOR_Y)),
    y,
    NOSE.z,
  ];
  face(BLACK, front(FLOOR_Y, -1), front(0.7, -1), front(0.7, 1), front(FLOOR_Y, 1));
  face(STEEL, front(0.7, -1), front(0.995, -1), front(0.995, 1), front(0.7, 1));
  face(BLACK, front(0.995, -1), front(NOSE.y, -1), front(NOSE.y, 1), front(0.995, 1));
  // Tail: the same with a red bar.
  const back = (y: number, side: number): V3 => [
    side * (0.94 + (0.06 * (y - FLOOR_Y)) / (TAIL.y - FLOOR_Y)),
    y,
    TAIL.z,
  ];
  face(BLACK, back(FLOOR_Y, 1), back(0.68, 1), back(0.68, -1), back(FLOOR_Y, -1));
  face(STEEL, back(0.68, 1), back(1.19, 1), back(1.19, -1), back(0.68, -1));
  face(TAILLIGHT, back(1.19, 1), back(TAIL.y, 1), back(TAIL.y, -1), back(1.19, -1));
  // Faceted black arches round the wheels, a little proud of the sides, and the door gaps.
  const x = -HALF - 0.025;
  for (const axle of CYBERTRUCK_AXLES) {
    const r = CYBERTRUCK_WHEEL.radius + 0.06;
    const outer = (dz: number, y: number): V3 => [x, y, axle + dz];
    const inner: V3[] = [outer(-r, FLOOR_Y), outer(-r * 0.6, 0.94), outer(r * 0.6, 0.94)];
    inner.push(outer(r, FLOOR_Y));
    const rim: V3[] = [outer(-r - 0.16, FLOOR_Y), outer(-r * 0.72, 1.06), outer(r * 0.72, 1.06)];
    rim.push(outer(r + 0.16, FLOOR_Y));
    const inset = ([, y, z]: V3, x: number): V3 => [x, y, z];
    for (let i = 1; i < 4; i++) {
      const a = inner[i - 1]!,
        b = inner[i]!,
        c = rim[i]!,
        d = rim[i - 1]!;
      sides(BLACK, a, b, c, d);
      sides(BLACK, d, c, inset(c, -0.939), inset(d, -0.939));
      sides(BLACK, b, a, inset(a, -0.68), inset(b, -0.68));
    }
    // Dark hollow behind the wheel.
    sides(BLACK, ...inner.map(p => inset(p, -0.68)).reverse());
  }
  const box = (paint: Paint, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const p = (a: number, b: number, c: number): V3 => [
      x + (a * w) / 2,
      y + (b * h) / 2,
      z + (c * d) / 2,
    ];
    for (const s of [-1, 1]) {
      face(paint, p(-s, -1, s), p(s, -1, s), p(s, 1, s), p(-s, 1, s));
      face(paint, p(s, -1, s), p(s, -1, -s), p(s, 1, -s), p(s, 1, s));
      face(paint, p(-1, s, s), p(1, s, s), p(1, s, -s), p(-1, s, -s));
    }
  };
  // Rolling bed cover, side rails and division between the two door windows.
  for (let i = 0; i < 17; i++) {
    const z = ROOF_END_Z + i * 0.093;
    const corner = (s: number, k: number): V3 => [s * 0.797, topY(z + k) + 0.006, z + k];
    face(BLACK, corner(-1, 0), corner(-1, 0.014), corner(1, 0.014), corner(1, 0));
  }
  const rail = (z: number, dx: number): V3 => [-topHalf(z) + dx, topY(z) + 0.012, z];
  sides(BLACK, rail(0.85, 0), rail(2.45, 0), rail(2.45, 0.196), rail(0.85, 0.032));
  sides(
    BLACK,
    [-1.004, beltY(0.05), 0.05],
    [-1.004, beltY(0.154), 0.154],
    rail(0.154, -0.008),
    rail(0.05, -0.008),
  );
  for (const side of [-1, 1]) {
    box(BLACK, side * 0.962, 0.44, 0, 0.065, 0.132, 1.97);
    box(BLACK, side * 1.012, 1.116, -1.033, 0.162, 0.055, 0.101);
    box(BLACK, side * 1.125, 1.172, -1.037, 0.193, 0.115, 0.126);
    box(STEEL, side * 1.125, 1.172, -0.97, 0.167, 0.089, 0.009);
    box(HEADLIGHT, side * 0.756, 0.676, -2.459, 0.254, 0.029, 0.026);
    box(TAILLIGHT, side * 0.859, 1.127, 2.461, 0.206, 0.098, 0.029);
  }
  box(BLACK, 0, 0.996, -2.452, 1.986, 0.069, 0.014);
  box(HEADLIGHT, 0, 1.009, -2.464, 1.943, 0.033, 0.014);
  box(BLACK, 0, 0.48, -2.439, 1.86, 0.24, 0.122);
  box(STEEL_TOP, 0, 0.405, -2.488, 1.364, 0.063, 0.071);
  box(BLACK, 0, 0.498, 2.437, 1.899, 0.236, 0.135);
  box(BLACK, 0, 0.711, 2.454, 1.677, 0.019, 0.016);
  box(BLACK, 0, 0.523, 2.511, 0.492, 0.151, 0.02);
  const plate: Paint = ['plate', 1, 1, 1];
  face(
    plate,
    [-0.22, 0.47, 2.526],
    [0.22, 0.47, 2.526],
    [0.22, 0.576, 2.526],
    [-0.22, 0.576, 2.526],
  );
  for (const z of [-0.95, 0.12, 0.98]) {
    const gap = (dz: number, y: number): V3 => [
      -0.947 - (0.06 * (y - FLOOR_Y)) / (beltY(z) - FLOOR_Y),
      y,
      z + dz,
    ];
    sides(BLACK, gap(0, 0.52), gap(0.009, 0.52), gap(0.009, beltY(z)), gap(0, beltY(z)));
  }
}

let cached: HeroGeometry | null = null;

export function cybertruckGeometry(): HeroGeometry {
  if (cached) return cached;
  const out: HeroGeometry = { positions: [], normals: [], colours: [], wheels: [], indices: [] };
  body(out);
  const wheel = buildWheel(CYBERTRUCK_WHEEL);
  CYBERTRUCK_AXLES.forEach((z, axle) => {
    for (const side of [1, -1] as const) {
      const centre = [side * TRACK_HALF, CYBERTRUCK_WHEEL.radius, z] as const;
      append(out, wheel, centre, axle === 0 ? WHEEL_KIND.front : WHEEL_KIND.rear, side);
    }
  });
  cached = out;
  return out;
}
