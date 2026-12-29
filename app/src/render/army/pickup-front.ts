// High nose, broad hexagonal intake and swept, two-level light clusters.
import { PICKUP } from '../../army/carrier';
import type { BusDetails } from '../bus-details';
import { frontSkin, type Section } from '../front-skin';
import { paint as p, sides, type Vec } from './paint';

const NOSE = -PICKUP.length / 2;
export const SIDE_M = 0.918;
export const COWL_Z = -1.33;
export const BELT_M = 1.265;
const SHOULDER = 1.101;
const SILVER = [0.763, 0.816, 0.856] as const;
const LAMP: Section[] = [
  [0.491, 1.066, 1.082],
  [0.535, 0.949, 1.087],
  [0.602, 0.917, 1.091],
  [0.723, 0.924, 1.095],
  [0.84, 0.943, 1.099],
  [0.91, 0.986, 1.1],
  [0.951, 1.05, 1.097],
];
const BUMPER: Section[] = [
  [0.658, 0.632, 0.654],
  [0.709, 0.537, 0.716],
  [0.774, 0.508, 0.779],
  [0.789, 0.511, 0.92],
  [0.858, 0.527, 0.936],
  [0.914, 0.603, 0.887],
  [0.938, 0.689, 0.806],
];
function depth(u: number, y: number) {
  return (
    NOSE +
    0.036 +
    0.104 * u * u +
    0.215 * u ** 8 +
    Math.max(0, 0.664 - y) * 0.59 +
    Math.max(0, y - 0.77) * 0.275
  );
}
export const WING_Z = depth(1, 0.403);
export function pickupFront(b: BusDetails) {
  for (const s of sides) {
    const { point, strip, grille, lens } = frontSkin(b, s, SIDE_M, depth);
    const stations = [
      0, 0.18, 0.32, 0.47, 0.531, 0.609, 0.67, 0.736, 0.81, 0.866, 0.913, 0.951, 0.979, 1,
    ];
    const levels = [0.403, 0.51, 0.664, 0.77, 0.914, SHOULDER];
    for (let i = 1; i < levels.length; i++) {
      const y = levels[i - 1]!,
        h = levels[i]!;
      strip(
        i === 1 ? p.rubber : p.field,
        0,
        stations.map(u => [u, y, h]),
      );
      const z = WING_Z;
      b.panel(p.field, point(1, h), [s * SIDE_M, h, z], [s * SIDE_M, y, z], point(1, y), [s, 0, 0]);
    }
    // Raised outer wings and twin creases taper from the screen towards the grille.
    const hood = (u: number, t: number): Vec => {
      const rib = Math.max(0, 1 - Math.abs(u - 0.67) * 8);
      const y =
        SHOULDER +
        (BELT_M - SHOULDER) * t +
        (0.055 + 0.029 * rib - 0.042 * u ** 6) * Math.sin(t * Math.PI);
      const z = depth(u, SHOULDER);
      return [s * SIDE_M * u, y, z + (COWL_Z - z) * t];
    };
    for (let k = 0; k < 6; k++) {
      const t = k / 6,
        v = (k + 1) / 6;
      for (let i = 1; i < stations.length; i++) {
        const a = stations[i - 1]!,
          c = stations[i]!;
        b.panel(p.field, hood(a, t), hood(c, t), hood(c, v), hood(a, v), [0, 1, 0]);
      }
      const a = hood(1, t),
        c = hood(1, v);
      const edge = (v: Vec): Vec => [v[0], 1.05, Math.max(WING_Z, v[2])];
      b.panel(p.field, c, edge(c), edge(a), a, [s, 0, 0]);
      b.tube(p.forest, 0.004, hood(0.81, t), hood(0.81, v));
    }
    grille(p.rubber, 0.012, [
      [0.435, 0.584],
      [0.615, 0.684],
      [0.608, 0.823],
      [0.496, 1.087],
    ]);
    grille(p.black, 0.023, [
      [0.439, 0.626],
      [0.595, 0.711],
      [0.581, 0.824],
      [0.49, 1.061],
    ]);
    grille(p.rubber, 0.034, [
      [0.59, 0.769],
      [0.586, 0.814],
    ]);
    for (let j = 0; j < 3; j++) {
      const y = 0.644 + j * 0.057,
        w = 0.56 - Math.abs(y - 0.799) * 0.51;
      grille(p.steel, 0.031, [
        [w, y],
        [w, y + 0.011],
      ]);
    }
    // Open cells sit on a dark backing instead of cutting through the shell.
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 6; i++) {
        const x = 0.044 + i * 0.085 + (j % 2) * 0.04,
          y = 0.834 + j * 0.057;
        const q = (u: number, v: number) => point(x + u, y + v, 0.034);
        b.panel(
          p.steel,
          q(-0.043, 0.022),
          q(-0.022, -0.007),
          q(-0.017, -0.001),
          q(-0.037, 0.025),
          [0, 0, -1],
        );
        b.panel(
          p.steel,
          q(0.043, 0.022),
          q(0.022, -0.007),
          q(0.017, -0.001),
          q(0.037, 0.025),
          [0, 0, -1],
        );
        b.panel(
          p.rubber,
          q(-0.043, 0.022),
          q(-0.022, 0.05),
          q(-0.017, 0.046),
          q(-0.037, 0.022),
          [0, 0, -1],
        );
        b.panel(
          p.rubber,
          q(0.043, 0.022),
          q(0.022, 0.05),
          q(0.017, 0.046),
          q(0.037, 0.022),
          [0, 0, -1],
        );
        b.panel(
          p.steel,
          q(-0.022, -0.007),
          q(0.021, -0.007),
          q(0.021, 0),
          q(-0.017, 0),
          [0, 0, -1],
        );
      }
    grille(p.edge, 0.016, [
      [0.396, 0.403],
      [0.539, 0.471],
      [0.505, 0.497],
    ]);
    grille(p.black, 0.018, [
      [0.519, 0.504],
      [0.481, 0.553],
    ]);
    strip(p.rubber, 0.015, BUMPER);
    strip(
      p.black,
      0.023,
      BUMPER.slice(1, -1).map(([u, l, h]) => [u, l + 0.016, h - 0.02]),
    );
    lens(0.806, 0.637, 0.066, SILVER, 0.04);
    strip(p.black, 0.017, LAMP);
    strip(
      p.steel,
      0.023,
      LAMP.slice(1, -1).map(([u, l, h]) => [u, l + 0.02, h - 0.011]),
    );
    strip(p.black, 0.03, [
      [0.565, 0.981, 1.05],
      [0.74, 0.941, 1.067],
      [0.829, 0.956, 1.067],
      [0.896, 1.027, 1.077],
    ]);
    lens(0.753, 1.011, 0.063, p.lamp, 0.04);
    strip(SILVER, 0.038, [
      [0.544, 1.046, 1.064],
      [0.73, 1.064, 1.081],
      [0.878, 1.068, 1.088],
      [0.946, 1.081, 1.089],
    ]);
    strip(SILVER, 0.04, [
      [0.565, 0.998, 1.046],
      [0.592, 0.964, 0.995],
      [0.701, 0.96, 0.982],
      [0.737, 0.941, 0.947],
    ]);
    strip(p.lamp, 0.043, [
      [0.59, 1.006, 1.024],
      [0.676, 1.014, 1.034],
    ]);
    strip(p.yellow, 0.038, [
      [0.836, 0.981, 1.015],
      [0.902, 1.037, 1.054],
    ]);
  }
  b.pad(p.edge, p.black, [0, 0.593, NOSE + 0.012], 0.503, 0.123, 0.044);
  b.turn(
    [0, 0.926, NOSE + 0.06],
    [0, 0, -1],
    24,
    [
      [0.115, -0.068, 0, p.black],
      [0.115, 0.012, 1, p.black],
    ],
    true,
  );
  // Three interlocking ovals.
  for (const [y, w, h] of [
    [0.926, 0.107, 0.072],
    [0.926, 0.029, 0.067],
    [0.95, 0.071, 0.022],
  ] as const) {
    const at = (i: number): Vec => [
      w * Math.cos((i * Math.PI) / 12),
      y + h * Math.sin((i * Math.PI) / 12),
      depth(0, y + h * Math.sin((i * Math.PI) / 12)) - 0.05,
    ];
    for (let i = 0; i < 24; i++) b.tube(SILVER, 0.006, at(i), at(i + 1), 4);
  }
}
