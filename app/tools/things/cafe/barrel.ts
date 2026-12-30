// The yellow kvass barrel of old streets: a tank on a trailer of two wheels, the tap and the place of
// the seller at one end, the drawbar at the other. Its front, along -z, has the word on it.
import type { Vec3 } from '../../cars/soup';
import { strokesOf } from './letters';
import { Mesh } from './mesh';

const YELLOW = 0xdca51e;
const HOOP = 0xc08a14;
const INK = 0x86281c;
const IRON = 0x2f3335;
const RUBBER = 0x25272a;
const STEEL = 0xb4b9ba;
const ENAMEL = 0xe6e6df;
const GLASS = 0xcfd8da;
const WOOD = 0x9a7448;

const TANK_M = 0.52;
const TANK_Y = 1.13;
/** Half of the tank up to its domed end, and the dome: further along, narrower. */
const HALF_M = 0.85;
const DOME = [
  [0, 1],
  [0.05, 0.9],
  [0.1, 0.6],
  [0.12, 0],
] as const;
const AXLE_X = -0.02;
const WHEEL_M = 0.31;
const TRACK_M = 0.67;
/** Legs reach into the ground: it is not level. */
const FOOT_M = -0.15;
const LETTERS_M = 0.4;

/** Points of a way no further apart than `step`: it bends with the tank. */
function dense(way: readonly (readonly [number, number])[], step: number): [number, number][] {
  return way.flatMap(([x, y], i) => {
    if (!i) return [[x, y]];
    const [ax, ay] = way[i - 1]!;
    const parts = Math.ceil(Math.hypot(x - ax, y - ay) / step);
    return Array.from({ length: parts }, (_, k): [number, number] => [
      ax + ((x - ax) * (k + 1)) / parts,
      ay + ((y - ay) * (k + 1)) / parts,
    ]);
  });
}

function word(m: Mesh, far: boolean): void {
  const proud = TANK_M + (far ? 0.06 : 0.006);
  for (const side of [1, -1])
    for (const stroke of strokesOf('КВАС', LETTERS_M))
      m.brush(
        INK,
        (u, v) => {
          const up = (v - LETTERS_M / 2 + 0.05) / TANK_M;
          return [-side * u, TANK_Y + proud * Math.sin(up), -side * proud * Math.cos(up)];
        },
        far ? stroke : dense(stroke, 0.07),
        0.06,
      );
}

function wheel(m: Mesh, far: boolean, side: number): void {
  const at: Vec3 = [AXLE_X, WHEEL_M - 0.02, side * TRACK_M];
  if (far) return m.box(RUBBER, [at[0], 0, at[2]], [0.54, 0.6, 0.17]);
  const tyre = [
    [-0.085, 0],
    [-0.085, 0.26],
    [-0.06, WHEEL_M],
    [0.06, WHEEL_M],
    [0.085, 0.26],
    [0.085, 0],
  ] as const;
  m.lathe(RUBBER, at, 2, tyre, 16);
  for (const [r, paint, out] of [
    [0.18, YELLOW, 0.092],
    [0.06, IRON, 0.105],
  ] as const) {
    const hub: [number, number][] = [
      [side * 0.08, r],
      [side * out, r * 0.9],
      [side * out, 0],
    ];
    m.lathe(paint, at, 2, side > 0 ? hub : hub.reverse(), 12);
  }
  // The mudguard: a band around the upper half of the wheel.
  const rib = (i: number, z: number): Vec3 => {
    const a = ((8 + i * 20.5) * Math.PI) / 180;
    return [at[0] + 0.39 * Math.cos(a), at[1] + 0.39 * Math.sin(a), at[2] + z];
  };
  for (let i = 0; i < 8; i++)
    m.cloth(YELLOW, IRON, rib(i, 0.12), rib(i, -0.12), rib(i + 1, -0.12), rib(i + 1, 0.12));
}

/** A straight bar between two points of the same height. */
function bar(m: Mesh, [ax, y, az]: Vec3, [bx, , bz]: Vec3, thick: number): void {
  m.box(
    IRON,
    [(ax + bx) / 2, y - thick / 2, (az + bz) / 2],
    [Math.hypot(bx - ax, bz - az), thick, thick],
    { yaw: Math.atan2(az - bz, bx - ax), bottom: true },
  );
}

export function barrel(far: boolean): Mesh {
  const m = new Mesh();
  const dome = far ? [DOME[0], DOME[3]] : DOME;
  const tank = [
    ...[...dome].reverse().map(([x, r]) => [-HALF_M - x, r * TANK_M] as const),
    ...dome.map(([x, r]) => [HALF_M + x, r * TANK_M] as const),
  ];
  m.lathe(YELLOW, [0, TANK_Y, 0], 0, tank, far ? 8 : 28);
  word(m, far);
  for (const side of [1, -1]) wheel(m, far, side);
  if (far) {
    m.box(IRON, [0, 0.46, 0], [2, 0.14, 0.6]);
    m.box(IRON, [1.35, 0.44, 0], [0.8, 0.06, 0.08]);
    m.box(YELLOW, [0, 1.6, 0], [0.4, 0.16, 0.4]);
    m.box(ENAMEL, [-1.2, 0.74, 0], [0.4, 0.05, 0.8]);
    return m;
  }

  for (const x of [-0.8, 0.8])
    m.lathe(
      HOOP,
      [x, TANK_Y, 0],
      0,
      [
        [-0.025, TANK_M],
        [-0.02, TANK_M + 0.012],
        [0.02, TANK_M + 0.012],
        [0.025, TANK_M],
      ],
      28,
    );
  // The hatch the kvass is poured in through.
  m.lathe(
    YELLOW,
    [0, 0, 0],
    1,
    [
      [1.6, 0.2],
      [1.72, 0.2],
      [1.72, 0.23],
      [1.75, 0.22],
      [1.78, 0],
    ],
    16,
  );
  m.box(IRON, [0, 1.77, 0], [0.16, 0.03, 0.03]);

  // The frame, the saddles of the tank and the axle.
  for (const z of [-0.3, 0.3]) {
    bar(m, [-1.02, 0.52, z], [1.0, 0.52, z], 0.07);
    bar(m, [1.0, 0.52, z], [1.72, 0.52, 0], 0.06);
    m.box(IRON, [-0.95, FOOT_M, z], [0.05, 0.5 - FOOT_M, 0.05]);
  }
  for (const x of [-0.6, 0.6]) m.box(IRON, [x, 0.53, 0], [0.09, 0.17, 0.66]);
  bar(m, [AXLE_X, 0.3, -TRACK_M], [AXLE_X, 0.3, TRACK_M], 0.06);
  for (const z of [-0.3, 0.3]) m.box(IRON, [AXLE_X, 0.3, z], [0.5, 0.2, 0.05]);
  // The ring of the drawbar and the little wheel under it.
  m.box(IRON, [1.78, 0.48, 0], [0.14, 0.05, 0.09], { bottom: true });
  m.box(IRON, [1.58, 0.1, 0], [0.05, 0.62, 0.05]);
  m.lathe(
    RUBBER,
    [1.58, 0.08, 0],
    2,
    [
      [-0.03, 0],
      [-0.03, 0.1],
      [0.03, 0.1],
      [0.03, 0],
    ],
    10,
  );

  // The end of the seller: the tap over a shelf with mugs, and a stool.
  m.box(STEEL, [-1.05, 0.93, 0], [0.18, 0.045, 0.045], { bottom: true });
  m.box(STEEL, [-1.13, 0.85, 0], [0.035, 0.1, 0.035], { bottom: true });
  m.box(INK, [-1.13, 0.97, 0], [0.03, 0.07, 0.09]);
  m.box(ENAMEL, [-1.24, 0.72, 0], [0.42, 0.04, 0.86], { bottom: true });
  for (const z of [-0.38, 0.38]) m.box(IRON, [-1.4, FOOT_M, z], [0.03, 0.72 - FOOT_M, 0.03]);
  for (const [x, z] of [
    [-1.32, -0.33],
    [-1.2, -0.29],
    [-1.31, -0.2],
    [-1.13, 0],
    [-1.3, 0.3],
  ] as const) {
    m.lathe(
      GLASS,
      [x, 0.76, z],
      1,
      [
        [0, 0.036],
        [0.13, 0.042],
        [0.12, 0],
      ],
      8,
    );
    m.box(GLASS, [x - 0.055, 0.79, z], [0.02, 0.07, 0.015]);
  }
  m.box(WOOD, [-1.78, 0.43, 0.35], [0.36, 0.04, 0.32], { bottom: true });
  for (const x of [-0.14, 0.14])
    for (const z of [-0.12, 0.12])
      m.box(WOOD, [-1.78 + x, FOOT_M, 0.35 + z], [0.035, 0.43 - FOOT_M, 0.035]);
  return m;
}
