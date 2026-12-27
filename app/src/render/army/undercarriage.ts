import { aircraft } from './airframe';
import { marker, paint as p, sides, type Vec } from './paint';
import type { BusDetails } from '../bus-details';

function wheel(b: BusDetails, side: number, centre: Vec, scale: number) {
  b.turn(
    centre,
    [side, 0, 0],
    16,
    [
      [0.219 * scale, -0.143 * scale, -0.65, p.rubber],
      [0.321 * scale, -0.098 * scale, 0, p.rubber],
      [0.321 * scale, 0.091 * scale, 0, p.rubber],
      [0.252 * scale, 0.147 * scale, 0.93, p.rubber],
      [0.193 * scale, 0.149 * scale, 1, p.rubber],
      [0.162 * scale, 0.127 * scale, 1, p.sun],
      [0.077 * scale, 0.167 * scale, 1, p.steel],
    ],
    true,
  );
}

function landingGear(b: BusDetails, s: number) {
  const wheelAt: Vec = [s * 2.127, -0.582, 1.883];
  for (const point of [
    [s * 1.437, 1.683, 1.131],
    [s * 0.778, 0.333, 2.588],
    [s * 1.082, 0.513, 0.271],
  ] as const)
    b.tube(p.steel, 0.053, point, wheelAt, 8);
  b.tube(p.edge, 0.043, [s * 2.127, -0.569, 1.886], [s * 1.667, 1.088, 1.316]);
  wheel(b, s, wheelAt, 1.17);
  wheel(b, s, [s * 0.151, -0.677, -4.118], 0.84);
  b.tube(p.steel, 0.046, [s * 0.323, 0.619, -3.144], [s * 0.043, -0.627, -4.126]);
  b.tube(p.edge, 0.044, [s * 0.082, 0.588, -4.519], [s * 0.077, -0.612, -4.151]);
}

function cabin(b: BusDetails, s: number) {
  for (const z of [-2.246, -1.031, 0.108, 1.304, 2.438]) {
    const x = (Math.abs(z) > 2.35 ? 1.417 : 1.482) * s;
    b.turn(
      [x, 1.872, z],
      [s, 0, 0],
      16,
      [
        [0.283, -0.052, 0, p.leaf],
        [0.287, 0.039, 0, p.leaf],
        [0.253, 0.053, 1, p.rubber],
        [0.213, 0.05, 1, p.lens],
        [0.183, 0.051, 1, p.black],
      ],
      true,
    );
    b.tube(p.glint, 0.014, [x + s * 0.054, 1.994, z - 0.144], [x + s * 0.054, 2.019, z + 0.055]);
  }
  for (const z of [-2.88, -1.601]) {
    b.tube(p.forest, 0.029, [s * 1.517, 0.989, z], [s * 1.51, 2.47, z]);
  }
  b.boxes.push(
    [p.edge, 0.062, 0.059, 0.219, s * 1.521, 1.419, -1.814],
    [p.leaf, 0.4, 0.052, 1.278, s * 1.687, 0.132, -2.212],
  );
  marker(b, s, 1.524, 1.384, 0.872, 0.462);
  // Long outboard tanks strapped beneath the portholes.
  b.turn(
    [s * 1.479, 0.736, -1.586],
    [0, 0, 1],
    14,
    [
      [0.121, 0, -1, p.field],
      [0.276, 0.179, -0.59, p.field],
      [0.321, 0.39, 0, p.leaf],
      [0.321, 4.078, 0, p.field],
      [0.288, 4.308, 0.6, p.leaf],
      [0.121, 4.472, 1, p.leaf],
    ],
    true,
  );
  for (const z of [-1.079, 0.313, 2.472])
    b.turn([s * 1.479, 0.736, z], [0, 0, 1], 14, [
      [0.329, 0, 0, p.steel],
      [0.329, 0.073, 0, p.steel],
    ]);
  b.tube(p.leaf, 0.103, [s * 1.238, 1.061, -0.848], [s * 2.559, 0.924, -0.846]);
  b.tube(p.steel, 0.035, [s * 1.484, 1.762, -0.332], [s * 2.55, 0.922, -0.847]);
  b.turn(
    [s * 2.426, 0.643, -0.679],
    [0, 0, -1],
    16,
    [
      [0.157, -1.008, 0, p.steel],
      [0.281, -0.773, 0, p.forest],
      [0.281, 0.918, 0, p.field],
      [0.24, 0.976, 1, p.steel],
    ],
    true,
  );
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI) / 3,
      r = i === 6 ? 0 : 0.152;
    b.turn(
      [s * 2.426 + r * Math.cos(a), 0.643 + r * Math.sin(a), -1.657],
      [0, 0, -1],
      8,
      [
        [0.067, 0, 0, p.rubber],
        [0.051, 0.016, 1, p.black],
      ],
      true,
    );
  }
}
export function fuselage() {
  const b = aircraft();
  for (const s of sides) {
    cabin(b, s);
    landingGear(b, s);
  }
  b.turn(
    [0, 0.692, -4.996],
    [0, -1, 0],
    16,
    [
      [0.268, 0, 0, p.forest],
      [0.314, 0.214, 0, p.steel],
      [0.269, 0.368, 0.73, p.rubber],
      [0.12, 0.531, 1, p.lens],
    ],
    true,
  );
  b.turn(
    [0, 0.399, -5.072],
    [0, -0.6, -0.8],
    16,
    [
      [0.192, 0, 0, p.steel],
      [0.18, 0.239, 0, p.leaf],
      [0.152, 0.242, 1, p.lamp],
    ],
    true,
  );
  return b.data();
}
