import { BARREL_M } from '../../army/armour';
import { BusDetails } from '../bus-details';
import { paint as p, sides, type Vec } from './paint';

function plates(b: BusDetails) {
  // Plates conform to the dome instead of sitting on a flat face.
  for (const s of sides)
    for (let k = 0; k < 8; k++) {
      const angle = (0.349 + k * 0.223) * s;
      const point = (r: number, y: number, u: number): Vec => [
        Math.sin(angle) * r + Math.cos(angle) * u,
        y,
        -Math.cos(angle) * r + Math.sin(angle) * u,
      ];
      for (let i = 0; i < 2; i++) {
        const r = 1.558 - i * 0.127,
          y = -0.193 + i * 0.282,
          w = 0.164 - i * 0.013;
        const out: Vec = [Math.sin(angle), 0.38, -Math.cos(angle)];
        const a = point(r, y, -w),
          c = point(r - 0.114, y + 0.261, w);
        const f = point(r, y, w),
          d = point(r - 0.114, y + 0.261, -w);
        b.panel((i + k) % 3 ? p.field : p.leaf, a, f, c, d, out);
        b.panel(
          p.sun,
          d,
          c,
          point(r - 0.264, y + 0.209, w),
          point(r - 0.264, y + 0.209, -w),
          [0, 1, 0],
        );
        for (const sign of sides)
          b.panel(
            p.forest,
            point(r, y, w * sign),
            point(r - 0.114, y + 0.261, w * sign),
            point(r - 0.264, y + 0.209, w * sign),
            point(r - 0.17, y, w * sign),
            [sign * Math.cos(angle), 0, sign * Math.sin(angle)],
          );
        b.tube(
          p.steel,
          0.016,
          point(r - 0.01, y + 0.042, -w * 0.7),
          point(r - 0.01, y + 0.042, w * 0.7),
        );
      }
    }
}

export function turret() {
  const b = new BusDetails();
  b.turn(
    [0, 0, 0],
    [0, 1, 0],
    32,
    [
      [1.01, -0.481, 0, p.rubber],
      [1.24, -0.396, -0.55, p.forest],
      [1.431, -0.163, -0.2, p.leaf],
      [1.397, 0.105, 0.33, p.field],
      [1.249, 0.3, 0.78, p.field],
      [0.827, 0.443, 0.96, p.sun],
      [0.426, 0.469, 1, p.field],
    ],
    true,
  );
  plates(b);
  for (const s of sides) {
    const x = s * 0.527;
    b.turn(
      [x, 0.409, 0.159],
      [0, 1, 0],
      16,
      [
        [0.402, 0, 0, p.leaf],
        [0.372, 0.077, 0, p.field],
        [0.339, 0.081, 1, p.rubber],
        [0.338, 0.109, 0, p.leaf],
        [0.314, 0.15, 0.91, p.field],
      ],
      true,
    );
    b.boxes.push(
      [p.steel, 0.281, 0.052, 0.116, x, 0.565, 0.393],
      [p.field, 0.3, 0.21, 0.239, x, 0.5, -0.342],
      [p.lens, 0.247, 0.113, 0.032, x, 0.494, -0.461],
      [p.leaf, 0.726, 0.413, 0.434, s * 0.638, 0.008, 1.323],
      [p.field, 0.749, 0.052, 0.461, s * 0.638, 0.232, 1.323],
    );
    for (const z of [0.22, 0.4, 0.58, 0.76])
      b.turn(
        [1.37 * s, -0.048, z],
        [s * 0.8, 0.6, 0],
        10,
        [
          [0.081, 0, 0, p.forest],
          [0.079, 0.218, 0, p.field],
          [0.064, 0.231, 1, p.black],
        ],
        true,
      );
    b.tube(p.steel, 0.01, [s * 0.8, 0.22, 0.78], [s * 0.826, s < 0 ? 2.19 : 1.55, 0.948]);
  }
  b.boxes.push(
    [p.leaf, 0.643, 0.578, 0.664, 0, 0, -1.333],
    [p.field, 0.349, 0.241, 0.472, 0.482, 0.634, 0.195],
  );
  b.turn(
    [0.49, 0.688, 0],
    [0, 0, -1],
    9,
    [
      [0.055, 0, 0, p.steel],
      [0.042, 0.903, 0, p.black],
      [0.073, 0.907, 0, p.steel],
      [0.065, 1.005, 0, p.black],
    ],
    true,
  );
  // Hooded searchlight with a raised metal rim.
  b.turn(
    [-0.664, 0.289, -1.024],
    [0, 0, -1],
    16,
    [
      [0.151, 0, 0, p.forest],
      [0.19, 0.283, 0, p.leaf],
      [0.178, 0.324, 1, p.edge],
      [0.146, 0.313, 1, p.lens],
      [0.072, 0.319, 1, p.glint],
    ],
    true,
  );
  return b.data();
}

export function barrel() {
  const b = new BusDetails();
  b.turn(
    [0, 0, 0],
    [0, 0, -1],
    16,
    [
      [0.24, 1.388, 0, p.rubber],
      [0.229, 1.722, 0, p.leaf],
      [0.157, 1.898, 0.8, p.field],
      [0.126, 1.925, 0.95, p.sun],
      [0.117, 2.833, 0, p.field],
      [0.164, 2.896, -0.8, p.leaf],
      [0.151, 3.519, 0, p.field],
      [0.114, 3.554, 0.87, p.sun],
      [0.098, 4.935, 0, p.leaf],
      [0.096, BARREL_M - 0.258, 0, p.field],
      [0.124, BARREL_M - 0.231, 0, p.steel],
      [0.124, BARREL_M, 0, p.steel],
      [0.085, BARREL_M, 1, p.edge],
      [0.081, BARREL_M - 0.053, 0, p.black],
      [0.078, BARREL_M - 0.462, 0, p.black],
    ],
    true,
  );
  for (const z of [2.021, 2.749, 3.638, 4.367, 4.989])
    b.turn(
      [0, 0, -z],
      [0, 0, -1],
      12,
      [
        [0.131, 0, 0, p.steel],
        [0.131, 0.041, 0, p.edge],
      ],
      true,
    );
  return b.data();
}
