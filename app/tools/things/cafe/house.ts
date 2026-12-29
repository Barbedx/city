// The little brick café behind the tent and the pole beside it, whitewashed as every spring. The
// front looks along -z, so what is on the left of the visitor lies at +x.
import type { Vec3 } from '../../cars/soup';
import { strokesOf } from './letters';
import { Mesh, type Paint } from './mesh';

const BRICK = { scan: 'brick_red__ffffff' } as const;
const TILES = { scan: 'roof_metal_tile__7d4437' } as const;
const PLAIN_BRICK = 0x9a5140;
const PLAIN_ROOF = 0x7d4437;
const FRAME = 0xe6e4dc;
const GLASS = { scan: 'glass__39434a' } as const;
const STONE = 0x77736c;
const STEP = 0xa9a59b;
const BOARD = 0xe9e3cf;
const INK = 0x24513a;
const LAMP = 0x2b2f31;
const SLATE = 0x26302c;
const CHALK = 0xd9d8d0;

const HALF_X = 3.6;
const HALF_Z = 2.6;
/** The foundation goes this deep: the lawn falls by half a metre along the house. */
const DEEP_M = -0.6;
const FLOOR_M = 0.26;
const EAVE_M = 2.75;
const RIDGE_M = 4.55;
const OVER_M = 0.4;
const SLOPE = (RIDGE_M - EAVE_M) / HALF_Z;
/** The gable over the door: middle, half width, face and height of its ridge. */
const GABLE = { x: 1.95, half: 1.5, z: -HALF_Z - 0.3, ridge: 4.25 } as const;

export function cafe(far: boolean): Mesh {
  const m = new Mesh();
  const wall: Paint = far ? PLAIN_BRICK : BRICK;
  const roof: Paint = far ? PLAIN_ROOF : TILES;
  const [x, z] = [HALF_X, HALF_Z];
  m.box(STONE, [0, DEEP_M, 0], [2 * x + 0.1, FLOOR_M - DEEP_M, 2 * z + 0.1]);
  // Walls, both ends up to the ridge.
  m.face(wall, [x, FLOOR_M, -z], [-x, FLOOR_M, -z], [-x, EAVE_M, -z], [x, EAVE_M, -z]);
  m.face(wall, [-x, FLOOR_M, z], [x, FLOOR_M, z], [x, EAVE_M, z], [-x, EAVE_M, z]);
  m.face(wall, [x, FLOOR_M, z], [x, FLOOR_M, -z], [x, EAVE_M, -z], [x, RIDGE_M, 0], [x, EAVE_M, z]);
  m.face(
    wall,
    [-x, FLOOR_M, -z],
    [-x, FLOOR_M, z],
    [-x, EAVE_M, z],
    [-x, RIDGE_M, 0],
    [-x, EAVE_M, -z],
  );
  // The roof: its front half is open where the gable comes through.
  const [ex, ez] = [x + OVER_M, z + OVER_M];
  const low = EAVE_M - OVER_M * SLOPE;
  const lift = 0.07;
  const sheet = (...points: Vec3[]): void => {
    m.face(roof, ...points.map(([px, py, pz]): Vec3 => [px, py + lift, pz]));
    if (!far) m.face(FRAME, ...[...points].reverse());
  };
  sheet([-ex, low, ez], [ex, low, ez], [ex, RIDGE_M, 0], [-ex, RIDGE_M, 0]);
  const { x: gx, half, z: gz, ridge } = GABLE;
  const [left, right] = [gx + half, gx - half];
  sheet([ex, low, -ez], [left, low, -ez], [left, RIDGE_M, 0], [ex, RIDGE_M, 0]);
  sheet([left, EAVE_M, -z], [right, EAVE_M, -z], [right, RIDGE_M, 0], [left, RIDGE_M, 0]);
  sheet([right, low, -ez], [-ex, low, -ez], [-ex, RIDGE_M, 0], [right, RIDGE_M, 0]);
  // The gable: brick below, a painted board with the name under its roof.
  m.box(STONE, [gx, DEEP_M, (gz - z) / 2], [2 * half + 0.1, FLOOR_M - DEEP_M, -gz - z + 0.1]);
  m.face(wall, [left, FLOOR_M, gz], [right, FLOOR_M, gz], [right, EAVE_M, gz], [left, EAVE_M, gz]);
  for (const side of [1, -1]) {
    const edge = gx + side * half;
    const points: Vec3[] = [
      [edge, FLOOR_M, -z],
      [edge, FLOOR_M, gz],
      [edge, EAVE_M, gz],
      [edge, EAVE_M, -z],
    ];
    m.face(wall, ...(side > 0 ? points : points.reverse()));
  }
  m.face(BOARD, [left, EAVE_M, gz], [right, EAVE_M, gz], [gx, ridge, gz]);
  const steep = (ridge - EAVE_M) / half;
  const out = half + 0.3;
  const front = gz - 0.3;
  const foot = ridge - out * steep;
  const back = (height: number): number => -HALF_Z + (height - EAVE_M) / SLOPE;
  for (const side of [1, -1]) {
    const points: Vec3[] = [
      [gx + side * out, foot, front],
      [gx, ridge, front],
      [gx, ridge, back(ridge)],
      [gx + side * out, foot, back(foot)],
    ];
    sheet(...(side > 0 ? points : points.reverse()));
  }
  if (far) {
    m.box(FRAME, [gx, FLOOR_M, gz], [1.5, 2.1, 0.06]);
    for (const wx of [-0.75, -2.45]) m.box(0x39434a, [wx, 1.1, -z], [1.2, 1.25, 0.06]);
    m.box(PLAIN_BRICK, [-1.9, 3.4, 1], [0.5, 1.7, 0.5]);
    return m;
  }
  // White boards along the eaves and the gable.
  m.box(FRAME, [0, low - 0.09, ez - 0.015], [2 * ex, 0.17, 0.03], { bottom: true });
  for (const [from, to] of [
    [left + 0.3, ex],
    [-ex, right - 0.3],
  ] as const)
    m.box(FRAME, [(from + to) / 2, low - 0.09, -ez + 0.015], [to - from, 0.17, 0.03], {
      bottom: true,
    });
  const rake: Vec3 = [gx, 0, front - 0.012];
  for (const side of [1, -1])
    m.stroke(
      FRAME,
      rake,
      [-1, 0, 0],
      [
        [side * out, foot - 0.02],
        [0, ridge - 0.02],
      ],
      0.17,
    );
  for (const end of [1, -1])
    for (const side of [1, -1])
      m.stroke(
        FRAME,
        [end * (ex + 0.012), 0, 0],
        [0, 0, -end],
        [
          [side * ez, low - 0.02],
          [0, RIDGE_M - 0.02],
        ],
        0.17,
      );
  m.box(BRICK, [-1.9, 3.4, 1], [0.5, 1.7, 0.5]);
  m.box(STEP, [-1.9, 5.1, 1], [0.6, 0.07, 0.6], { bottom: true });

  // The name of the house, a small spruce over it.
  const ink: Vec3 = [gx, 0, gz - 0.012];
  const write = (text: string, y: number, height: number, width: number): void => {
    for (const stroke of strokesOf(text, height))
      m.stroke(INK, [ink[0], y, ink[2]], [-1, 0, 0], stroke, width);
  };
  write('ПІД ЯЛИНОЮ', 2.86, 0.21, 0.036);
  write('КАФЕ', 3.18, 0.26, 0.044);
  for (const [y, w, h] of [
    [3.54, 0.17, 0.17],
    [3.64, 0.13, 0.15],
    [3.74, 0.09, 0.14],
  ] as const)
    m.face(INK, [gx + w, y, ink[2]], [gx - w, y, ink[2]], [gx, y + h, ink[2]]);

  // The door with two wings, steps before it and a lamp on either side.
  m.box(STEP, [gx, DEEP_M, gz - 0.55], [2.2, FLOOR_M - 0.13 - DEEP_M, 1.1]);
  m.box(STEP, [gx, DEEP_M, gz - 0.35], [1.9, FLOOR_M - DEEP_M, 0.7]);
  frame(m, [gx, FLOOR_M, gz], 'front', 1.56, 2.12, [0], 0.55);
  for (const side of [1, -1]) {
    m.box(LAMP, [gx + side * 1.08, 1.98, gz - 0.09], [0.12, 0.2, 0.16], { bottom: true });
    m.box(0xf3e3b0, [gx + side * 1.08, 1.86, gz - 0.09], [0.1, 0.12, 0.12], { bottom: true });
    m.box(LAMP, [gx + side * 0.07, 1.15, gz - 0.09], [0.025, 0.3, 0.03]);
  }
  for (const wx of [-0.75, -2.45]) {
    frame(m, [wx, 1.05, -z], 'front', 1.25, 1.35, [0], 0);
    m.box(FRAME, [wx, 0.99, -z - 0.08], [1.4, 0.05, 0.18], { bottom: true });
  }
  for (const side of ['left', 'right'] as const)
    for (const wz of [-1.2, 1.2])
      frame(m, [side === 'left' ? x : -x, 1.05, wz], side, 1.1, 1.35, [0], 0);
  frame(m, [1.6, 1.05, z], 'back', 1.1, 1.35, [0], 0);
  m.box(0x5c4a3b, [-1.6, FLOOR_M, z + 0.02], [0.95, 2.05, 0.06]);
  // What there is today, in chalk.
  m.box(SLATE, [-1.6, 1.3, -z - 0.02], [0.4, 0.6, 0.04], { bottom: true });
  for (const [i, wide] of [0.13, 0.1, 0.14, 0.08].entries())
    m.stroke(
      CHALK,
      [-1.6, 1.78 - i * 0.12, -z - 0.047],
      [-1, 0, 0],
      [
        [-wide, 0],
        [wide, 0],
      ],
      0.022,
    );
  return m;
}

type Side = 'front' | 'back' | 'left' | 'right';
const WAYS: Readonly<Record<Side, { right: Vec3; out: Vec3 }>> = {
  front: { right: [-1, 0, 0], out: [0, 0, -1] },
  back: { right: [1, 0, 0], out: [0, 0, 1] },
  left: { right: [0, 0, -1], out: [1, 0, 0] },
  right: { right: [0, 0, 1], out: [-1, 0, 0] },
};

/** Glass in a white frame with posts at `posts`; below `panel` it is boarded. */
function frame(
  m: Mesh,
  [x, y, z]: Vec3,
  side: Side,
  w: number,
  h: number,
  posts: readonly number[],
  panel: number,
): void {
  const { right, out } = WAYS[side];
  const at = (u: number, v: number, off: number): Vec3 => [
    x + right[0] * u + out[0] * off,
    y + v,
    z + right[2] * u + out[2] * off,
  ];
  const pane = (paint: Paint, v0: number, v1: number, off: number): void =>
    m.face(paint, at(-w / 2, v0, off), at(w / 2, v0, off), at(w / 2, v1, off), at(-w / 2, v1, off));
  pane(GLASS, panel, h, 0.02);
  if (panel) pane(FRAME, 0, panel, 0.03);
  const bar = 0.08;
  const post = (u: number): void =>
    m.box(
      FRAME,
      at(u, 0, 0.03),
      side === 'front' || side === 'back' ? [bar, h, 0.06] : [0.06, h, bar],
    );
  const beam = (v: number): void =>
    m.box(
      FRAME,
      at(0, v, 0.03),
      side === 'front' || side === 'back' ? [w, bar, 0.06] : [0.06, bar, w],
      { bottom: true },
    );
  for (const u of [-w / 2 + bar / 2, w / 2 - bar / 2, ...posts]) post(u);
  for (const v of [0, h - bar, ...(panel ? [panel] : [h * 0.68])]) beam(v);
}

const POLE_M = 7.95;
const WHITEWASH_M = 1.55;
const CONCRETE = 0x9b9890;
const LIME = 0xecebe4;

/** A concrete pole under the wires of the street, its foot white with lime. */
export function pole(far: boolean): Mesh {
  const m = new Mesh();
  const sides = far ? 5 : 10;
  const radius = (y: number): number => 0.17 - (0.07 * Math.max(y, 0)) / POLE_M;
  const tube = (paint: Paint, y0: number, y1: number, extra: number): void => {
    const ring = (y: number): Vec3[] =>
      Array.from({ length: sides }, (_, i) => {
        const a = (-2 * Math.PI * i) / sides;
        const r = radius(y) + extra;
        return [r * Math.cos(a), y, r * Math.sin(a)];
      });
    const [low, high] = [ring(y0), ring(y1)];
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      m.face(paint, low[i]!, low[next]!, high[next]!, high[i]!);
    }
    m.face(paint, ...high);
  };
  tube(LIME, -0.3, WHITEWASH_M, 0.004);
  tube(CONCRETE, WHITEWASH_M, POLE_M, 0);
  if (far) return m;
  // Lime runs down in drops: the edge of the white is never a clean ring.
  for (let i = 0; i < sides; i += 1) {
    const a = (-2 * Math.PI * (i + 0.5)) / sides;
    const r = (radius(WHITEWASH_M) + 0.004) * Math.cos(Math.PI / sides) + 0.001;
    const high = 0.03 + 0.05 * ((i * 7) % 4);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const at = (u: number, y: number): Vec3 => [r * cos + u * sin, y, r * sin - u * cos];
    m.face(
      LIME,
      at(-0.045, WHITEWASH_M - 0.02),
      at(0.045, WHITEWASH_M - 0.02),
      at(0.015, WHITEWASH_M + high),
    );
  }
  m.box(0x6f7477, [0, POLE_M - 0.16, 0], [0.07, 0.07, 0.62], { bottom: true });
  for (const z of [-0.17, 0.17]) m.box(0xe4e6e2, [0, POLE_M - 0.09, z], [0.07, 0.11, 0.07]);
  return m;
}
