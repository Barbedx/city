// The Mk6 facelift. All points here are metres in the local coordinates of jetta.glb.
// The middle level keeps just the identification details and lights.
import { partClassByte, type PartClass } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';
import { rearBumper, cornerLights } from './jetta-bumper';
import type { Fittings, Point } from './car-fittings';

const STEEL = 0xc3cdd5;
const GASKET = 0x14151a;
const PLATE_WIDTH_M = 0.52;
const PLATE_HEIGHT_M = 0.11;
const ORIGINAL_HALF_M = 0.35;

/** The registration in the atlas has its own four corners on each end of the car.
 * Scale those faces about their centres, keeping the lettering and plate normals. */
export function seatPlates(body: CarGeometryData): void {
  const { positions: p, colours } = body;
  for (let i = 0; i < p.length / 3; i++) {
    if (colours[i * 4 + 3] !== partClassByte('gloss')) continue;
    const k = 3 * i;
    const x = p[k]!,
      y = p[k + 1]!,
      z = p[k + 2]!;
    if (Math.abs(Math.abs(x) - ORIGINAL_HALF_M) > 0.001 || Math.abs(z) < 2.29) continue;
    const rear = z > 0;
    const up = Math.sign(y - (rear ? 0.83 : 0.42));
    p[k] = (Math.sign(x) * PLATE_WIDTH_M) / 2;
    p[k + 1] = (rear ? 0.766 : 0.42) + (up * PLATE_HEIGHT_M) / 2;
    p[k + 2] = rear ? 2.331 - up * 0.009 : -2.344;
  }
}

// A ring with a bevel, or a dished cap when the inside radius reaches zero.
function ring(
  mesh: Fittings,
  x: number,
  y: number,
  z: number,
  side: number,
  outer: number,
  inner: number,
  depth: number,
  part: PartClass,
  colour: number,
  rake = 0,
) {
  const steps = outer > 0.055 ? 20 : 10;
  const point = (i: number, r: number, h: number): Point => {
    const a = (side * i * 2 * Math.PI) / steps;
    return [x + r * Math.cos(a), y + r * Math.sin(a), z + h * side + rake * r * Math.sin(a)];
  };
  for (let i = 0; i < steps; i++) {
    mesh.face(
      part,
      colour,
      point(i, outer, 0),
      point(i + 1, outer, 0),
      point(i + 1, inner, depth),
      inner ? point(i, inner, depth) : undefined,
    );
  }
}

function badge(mesh: Fittings, side: number, y: number, z: number, r: number) {
  const rake = side < 0 ? 0.423 : -0.293;
  ring(mesh, 0, y, z, side, r, r * 0.86, 0.007, 'chrome', STEEL, rake);
  ring(mesh, 0, y, z + side * 0.007, side, r * 0.86, 0, -0.002, 'trim', 0x101b28, rake);
  const mark = (x: number, h: number): Point => [x * r, h * r + y, z + side * 0.009 + rake * h * r];
  // The two strokes of the existing grille emblem, set forward of its dark centre.
  for (const s of [-1, 1]) {
    const stroke = (x: number, h: number, u: number, v: number) => {
      const w = 0.064;
      const a = mark(s * (x - w), h),
        b = mark(s * (x + w), h),
        c = mark(s * (u + w), v),
        d = mark(s * (u - w), v);
      if (side * s * (v - h) > 0) mesh.face('chrome', 0xf3f6fe, a, b, c, d);
      else mesh.face('chrome', 0xf3f6fe, d, c, b, a);
    };
    stroke(0.36, 0.79, 0.015, 0.085);
    stroke(0.76, 0.38, 0.38, -0.76);
    stroke(0.38, -0.76, 0.015, -0.065);
  }
}

// Follow the crown of the lid and the sweep of the bumper. The lighter upper
// edges and dark returns meet along the same curve, also at the corners.
function rearStrip(
  mesh: Fittings,
  from: number,
  to: number,
  upper: Point,
  lower: Point,
  part: PartClass,
  rgb: number,
) {
  const steps = Math.ceil((to - from) / 0.135);
  const at = (i: number, [y, z, sweep]: Point): Point => {
    const x = from + ((to - from) * i) / steps;
    // Feather the stamped creases back into the sheet at the side of the boot.
    const inset = from < -0.5 && (i === 0 || i === steps) && y > 0.55 ? 0.026 : 0;
    return [x, y, z - sweep * x * x - inset];
  };
  for (let i = 0; i < steps; i++)
    mesh.face(part, rgb, at(i, lower), at(i + 1, lower), at(i + 1, upper), at(i, upper));
}

function lamps(mesh: Fittings) {
  for (const s of [-1, 1]) {
    // Trapezoidal two-piece red lens, thin reversing strip and an inset light guide.
    const point = (u: number, v: number, h: number): Point => {
      const x = 0.345 + 0.408 * u + 0.021 * v * (1 - u);
      const y = 0.823 + 0.158 * v + u * (0.015 * v - 0.01);
      return [s * x, y, 2.315 - 0.255 * (y - 0.82) - 0.123 * x * x + h];
    };
    const band = (
      low: number,
      high: number,
      depth: number,
      part: PartClass,
      rgb: number,
      from = 0,
      to = 1,
    ) => {
      const count = to - from < 0.1 ? 1 : 4;
      for (let i = 0; i < count; i++) {
        const a = from + ((to - from) * i) / count,
          b = from + ((to - from) * (i + 1)) / count;
        const l = s > 0 ? a : b,
          r = s > 0 ? b : a;
        mesh.face(
          part,
          rgb,
          point(l, low, depth),
          point(r, low, depth),
          point(r, high, depth),
          point(l, high, depth),
        );
      }
    };
    band(0, 1, 0.002, 'gloss', 0x430510);
    band(0.06, 0.94, 0.004, 'rearLamp', 0x850916, 0.025, 0.982);
    band(0.32, 0.46, 0.006, 'chrome', 0xd1d7de, 0.036, 0.971);
    band(0.49, 0.74, 0.007, 'rearLamp', 0xe2111c, 0.047, 0.955);
    band(0.79, 0.88, 0.008, 'rearLamp', 0xff2731, 0.086, 0.932);
    band(0.1, 0.305, 0.005, 'gloss', 0x520611, 0.055, 0.955);
    band(0, 1, 0.011, 'trim', GASKET, 0.555, 0.576);
  }
}

// Wrap each lens onto the wing. Each station gives its lower and upper edges,
// taken from the body section at that distance along the car.
const WRAP: readonly [Point, Point][] = [
  [
    [0.748, 0.814, 2.24],
    [0.752, 0.994, 2.196],
  ],
  [
    [0.799, 0.827, 2.151],
    [0.783, 0.995, 2.121],
  ],
  [
    [0.844, 0.846, 2.054],
    [0.822, 0.995, 2.047],
  ],
  [
    [0.86, 0.857, 1.96],
    [0.837, 0.993, 1.96],
  ],
  [
    [0.866, 0.865, 1.865],
    [0.845, 0.989, 1.865],
  ],
  [
    [0.861, 0.971, 1.743],
    [0.854, 0.985, 1.743],
  ],
];

function wing(mesh: Fittings) {
  for (const s of [-1, 1]) {
    const point = (i: number, u: number, lift: number): Point => {
      const [a, b] = WRAP[i]!;
      return [
        s * (a[0] + (b[0] - a[0]) * u + lift),
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
      ];
    };
    // Give the adjoining strips the same normals along each station. A moving
    // sun reflection then crosses the curved lens without lighting up a whole quad.
    const normals = WRAP.map((_, i): Point => {
      const a = point(Math.max(0, i - 1), 0.5, 0),
        b = point(Math.min(WRAP.length - 1, i + 1), 0.5, 0);
      const x = s * (a[2] - b[2]),
        z = s * (b[0] - a[0]);
      const y = 0.15 * x * s + 0.26 * z;
      const length = Math.hypot(x, y, z);
      return [x / length, y / length, z / length];
    });
    for (let i = 1; i < WRAP.length; i++) {
      const a = s > 0 ? i - 1 : i,
        b = s > 0 ? i : i - 1;
      const strip = (lo: number, hi: number, h: number, part: PartClass, tint: number) => {
        mesh.face(part, tint, point(a, lo, h), point(b, lo, h), point(b, hi, h), point(a, hi, h), [
          normals[a]!,
          normals[b]!,
        ]);
      };
      strip(0, 1, 0, 'gloss', 0x46040e);
      strip(0.07, 0.92, 0.003, 'rearLamp', 0x880312);
      strip(0.5, 0.8, 0.005, 'rearLamp', 0xd60a14);
      strip(0.34, 0.43, 0.005, 'gloss', 0x99949a);
    }
  }
}

export function jettaTrim(mesh: Fittings, close: boolean) {
  lamps(mesh);
  wing(mesh);
  badge(mesh, 1, 0.975, 2.266, 0.064);
  badge(mesh, -1, 0.637, -2.302, 0.083);
  mesh.box('trim', GASKET, 0, 0.766, 2.31, 0.544, 0.132, 0.022);
  mesh.box('trim', GASKET, 0, 0.42, -2.331, 0.544, 0.13, 0.024);
  if (!close) return;
  // Segmented light guides just below the boot seam; leave a break at the panel joint.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      if (i === 6) continue;
      const point = (u: number, y: number): Point => {
        const x = side * (0.378 + 0.03 * u);
        return [x, y, 2.325 - 0.255 * (y - 0.82) - 0.123 * x * x];
      };
      const a = side > 0 ? i : i + 0.79,
        b = side > 0 ? i + 0.79 : i;
      mesh.face(
        'rearLamp',
        0xff7160,
        point(a, 0.913),
        point(b, 0.913),
        point(b, 0.932),
        point(a, 0.932),
      );
    }
  }
  // Upper deck lip, return, handle shadow and lower edge of the boot lid.
  rearStrip(mesh, -0.718, 0.718, [1.077, 2.23, 0.154], [1.055, 2.273, 0.143], 'body', 0xffffff);
  rearStrip(mesh, -0.718, 0.718, [1.055, 2.273, 0.143], [1.029, 2.238, 0.142], 'body', 0x95969a);
  rearStrip(mesh, -0.373, 0.373, [0.86, 2.308, 0.127], [0.834, 2.322, 0.127], 'body', 0xffffff);
  rearStrip(mesh, -0.373, 0.373, [0.834, 2.322, 0.127], [0.823, 2.299, 0.127], 'trim', GASKET);
  rearStrip(mesh, -0.571, 0.571, [0.655, 2.322, 0.115], [0.619, 2.337, 0.115], 'body', 0xffffff);
  rearStrip(mesh, -0.571, 0.571, [0.619, 2.337, 0.115], [0.601, 2.315, 0.115], 'body', 0x74757a);
  // Lower edge of the painted section, with the recess for the twin pipes.
  rearStrip(mesh, -0.7, 0.7, [0.44, 2.31, 0.126], [0.386, 2.312, 0.14], 'body', 0xe8ecf1);
  rearStrip(mesh, -0.7, 0.7, [0.386, 2.312, 0.14], [0.335, 2.241, 0.144], 'trim', 0x22252a);
  rearStrip(mesh, -0.7, 0.7, [0.335, 2.241, 0.144], [0.313, 2.13, 0.14], 'trim', 0x141619);
  rearBumper(mesh);
  cornerLights(mesh);
  for (const x of [-0.54, -0.455]) {
    ring(mesh, x, 0.351, 2.21, 1, 0.035, 0.035, 0.105, 'chrome', 0x75797c);
    ring(mesh, x, 0.351, 2.315, 1, 0.035, 0.028, 0.004, 'chrome', STEEL);
    ring(mesh, x, 0.351, 2.319, 1, 0.028, 0, -0.002, 'trim', 0x040505);
  }
  for (const side of [-1, 1]) {
    // Lower fog lamps with a recessed inner lens.
    const x = side * 0.649;
    ring(mesh, x, 0.337, -2.268, -1, 0.041, 0.034, 0.005, 'chrome', STEEL);
    ring(mesh, x, 0.337, -2.273, -1, 0.034, 0.022, -0.003, 'trim', 0x121825);
    ring(mesh, x, 0.337, -2.27, -1, 0.022, 0, 0.007, 'gloss', 0x7696a6);
    mesh.box('chrome', STEEL, 0.894 * side, 0.338, -0.06, 0.009, 0.014, 1.81);
  }
}
