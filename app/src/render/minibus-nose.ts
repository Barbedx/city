import type { BusShape } from '../bus/seats';
import type { BusDetails } from './bus-details';
import type { Colour } from './bus-parts';
import { COWL_M, VAN_SILL_M } from './bus-windows';
import { frontSkin, type Section } from './front-skin';

const INTAKE: Colour = [0.028, 0.036, 0.042];
const PLASTIC: Colour = [0.14, 0.16, 0.18];
const CHROME: Colour = [0.73, 0.79, 0.83];
const GLASS: Colour = [0.37, 0.47, 0.54];
const LAMP: Colour = [0.89, 0.92, 0.96];
const AMBER: Colour = [1, 0.47, 0.055];
export const WING_M = 0.599;
export const vanWingHeight = (length: number) => (length > 7 ? 0.977 : 0.918);
const SPRINTER: Section[] = [
  [0.53, 0.64, 0.665],
  [0.576, 0.631, 0.743],
  [0.64, 0.642, 0.849],
  [0.7, 0.65, 0.914],
  [0.78, 0.676, 0.962],
  [0.845, 0.71, 0.981],
  [0.899, 0.767, 0.968],
  [0.916, 0.89, 0.942],
];
const GAZ: Section[] = [
  [0.431, 0.642, 0.667],
  [0.49, 0.637, 0.762],
  [0.58, 0.635, 0.842],
  [0.67, 0.636, 0.9],
  [0.749, 0.647, 0.918],
  [0.804, 0.665, 0.907],
  [0.838, 0.712, 0.88],
  [0.84, 0.779, 0.838],
];
const lipM = (long: boolean) => (long ? 0.597 : 0.617);
const foldM = (long: boolean) => (long ? 0.886 : 0.862);
// The two vans have a different bonnet break. Below it the bumper rolls
// under the grille. Across it the sheet wraps around to the wheel arch.
function setback(u: number, y: number, long: boolean) {
  const z = 0.014 + 0.052 * u * u + 0.26 * u ** 6;
  const apron = Math.max(0, 0.43 - y) * 0.49;
  const face = Math.max(0, y - lipM(long)) * (long ? 0.31 : 0.26);
  const hood = Math.max(0, y - lipM(long)) ** 2 * (long ? 0.68 : 0.57);
  return z + apron + face + hood;
}
// Match the luminous disc to the curved face rather than a flat billboard.
export function vanLightDepth(shape: BusShape, x: number, y: number) {
  return setback((2 * Math.abs(x)) / shape.width, y, shape.length > 7) - 0.042;
}
export function vanBulb(shape: BusShape) {
  const long = shape.length > 7,
    u = long ? 0.786 : 0.722,
    y = long ? 0.814 : 0.775;
  return { x: (shape.width * u) / 2, y };
}

export function vanNose(b: BusDetails, shape: BusShape, paint: Colour, far: boolean) {
  const { length, width } = shape;
  const nose = -length / 2,
    half = width / 2,
    long = length > 7;
  const lip = lipM(long),
    fold = foldM(long);
  const bottom = Math.max(0.19, shape.floor - 0.31);
  const bulb = vanBulb(shape);
  const stations = [0, 0.22, 0.42, 0.51, 0.59, 0.66, 0.72, 0.78, 0.83, 0.875, 0.92, 0.96, 1];
  const head = vanWingHeight(length);
  const rows = [bottom, 0.365, 0.43, lip - 0.049, lip, 0.725, fold, head];
  const depth = (u: number, y: number) => nose + setback(u, y, long);
  for (const s of [-1, 1]) {
    const { point, strip, grille, lens } = frontSkin(b, s, half, depth);
    const outward = [s, 0, 0] as const;
    for (let j = 1; j < rows.length; j++) {
      const upper = rows[j]!,
        lower = rows[j - 1]!;
      const colour = upper > lip ? paint : upper <= 0.365 ? INTAKE : PLASTIC;
      strip(
        colour,
        0,
        stations.map(u => [u, lower, upper]),
      );
      b.panel(
        colour,
        point(1, lower),
        point(1, upper),
        [s * half, upper, nose + WING_M],
        [s * half, lower, nose + WING_M],
        outward,
      );
    }
    // Crown and two stamped ribs lead to the base of the screen.
    const hood = (u: number, t: number) => {
      const ridge = Math.max(0, 1 - Math.abs(u - 0.66) * 14);
      const h =
        head +
        (VAN_SILL_M - head) * t +
        (0.025 + 0.025 * ridge - 0.035 * u * u) * Math.sin(t * Math.PI);
      const z = depth(u, head);
      return [s * u * half, h, z + (nose + COWL_M - z) * t] as const;
    };
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1]!,
        v = stations[i]!;
      for (let k = 0; k < 4; k++)
        b.panel(
          paint,
          hood(a, k / 4),
          hood(v, k / 4),
          hood(v, (k + 1) / 4),
          hood(a, (k + 1) / 4),
          [0, 1, 0],
        );
    }
    const join = [s * half, head, nose + WING_M] as const;
    for (let k = 0; k < 4; k++) {
      const a = hood(1, k / 4),
        c = hood(1, (k + 1) / 4);
      b.panel(paint, join, a, c, c, outward);
    }
    const outline = long ? SPRINTER : GAZ;
    strip(INTAKE, 0.014, outline);
    strip(
      long ? PLASTIC : GLASS,
      0.02,
      outline.map(([x, a, h]) => [x, a + 0.014, h - 0.014]),
    );
    const inset = long ? 0.534 : 0.436;
    grille(long ? PLASTIC : CHROME, 0.009, [
      [inset - 0.093, lip + 0.008],
      [inset - 0.03, lip + 0.076],
      [inset, fold - 0.02],
      [inset - 0.016, fold],
    ]);
    grille(INTAKE, 0.017, [
      [inset - 0.112, lip + 0.03],
      [inset - 0.054, lip + 0.088],
      [inset - 0.026, fold - 0.026],
    ]);
    grille(INTAKE, 0.019, [
      [0.455, 0.309],
      [0.51, 0.354],
      [0.534, 0.43],
      [0.55, 0.496],
      [0.495, 0.513],
    ]);
    if (far) {
      strip(LAMP, 0.022, outline.slice(1, -1));
      continue;
    }
    const u = bulb.x / half;
    lens(u, bulb.y, long ? 0.087 : 0.081, LAMP, 0.027);
    lens(u - 0.133, bulb.y - 0.053, 0.053, LAMP, 0.027);
    strip(
      AMBER,
      0.029,
      long
        ? [
            [0.811, 0.93, 0.953],
            [0.85, 0.906, 0.962],
            [0.89, 0.875, 0.946],
          ]
        : [
            [0.73, 0.87, 0.901],
            [0.795, 0.844, 0.893],
            [0.826, 0.816, 0.864],
          ],
    );
    strip(INTAKE, 0.011, [
      [0.603, 0.407, 0.423],
      [0.65, 0.367, 0.474],
      [0.777, 0.355, 0.506],
      [0.852, 0.359, 0.499],
      [0.894, 0.382, 0.456],
    ]);
    lens(0.776, 0.427, 0.049, CHROME, 0.024);
    for (let i = 0; i < 4; i++) {
      const y = 0.332 + i * 0.049;
      grille(PLASTIC, 0.027, [
        [0.455 + i * 0.018, y],
        [0.455 + i * 0.018, y + 0.011],
      ]);
    }
    if (long) {
      for (const y of [0.695, 0.786])
        grille(GLASS, 0.024, [
          [0.37 + (y - 0.695), y],
          [0.38 + (y - 0.695), y + 0.018],
        ]);
      for (let i = 0; i < 5; i++) {
        const v = 0.735 + 0.039 * i;
        const vent = (x: number, t: number) => {
          const [u, h, z] = hood(x, t);
          return [u, h + 0.006, z] as const;
        };
        b.panel(
          INTAKE,
          vent(0.236, v),
          vent(0.55, v),
          vent(0.55, v + 0.027),
          vent(0.236, v + 0.027),
          [0, 1, 0],
        );
      }
    } else {
      for (let i = 1; i < 11; i++) {
        const x = i * 0.036;
        strip(CHROME, 0.024, [
          [x - 0.005, 0.669, 0.831],
          [x + 0.005, 0.669, 0.831],
        ]);
      }
    }
  }
  b.boxes.push([INTAKE, 0.554, 0.14, 0.108, 0, 0.39, nose + 0.035]);
  if (far) return;
  if (long) {
    // The emblem follows the rake of the grille, including the outer rim.
    const y = 0.743;
    const at = (x: number, h: number, lift: number) =>
      [x, y + h, depth(Math.abs(x) / half, y + h) - lift] as const;
    const ring = (i: number, r: number, lift: number) =>
      at(r * Math.cos((i * Math.PI) / 16), r * Math.sin((i * Math.PI) / 16), lift);
    for (let i = 0; i < 32; i++) {
      const a = ring(i, 0.134, 0.036),
        c = ring(i + 1, 0.134, 0.036);
      const m = ring(i, 0.117, 0.036),
        n = ring(i + 1, 0.117, 0.036);
      b.panel(CHROME, a, c, n, m, [0, 0, -1]);
      b.panel(INTAKE, m, n, at(0, 0, 0.03), at(0, 0, 0.03), [0, 0, -1]);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3;
      const q = (u: number, v: number) =>
        at(u * Math.cos(a) + v * Math.sin(a), v * Math.cos(a) - u * Math.sin(a), 0.041);
      b.panel(CHROME, q(-0.021, 0.01), q(0, 0.128), q(0.021, 0.01), q(0, -0.024), [0, 0, -1]);
    }
  } else b.pad(AMBER, CHROME, [0, 0.774, nose + 0.046], 0.088, 0.106, 0.047, 0.25);
}
