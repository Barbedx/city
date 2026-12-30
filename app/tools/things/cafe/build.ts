// bun tools/things/cafe/build.ts
// The summer café of a small town: a peaked tent with its tables, a low brick fence with ironwork,
// the brick house behind them, a kvass barrel and a whitewashed pole. Drawn here from scratch, with lettering of our own; writes public/assets/things/cafe.
// Counts of triangles belong into EQUIPMENT (src/render/city/things/equipment.ts).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Vec3 } from '../../cars/soup';
import { EQUIPMENT } from '../../../src/render/city/things/equipment';
import type { LibraryJson } from '../../../src/render/city/things/library-types';
import { barrel } from './barrel';
import { cafe, pole } from './house';
import { strokesOf } from './letters';
import { CANVAS, Mesh } from './mesh';

const WHITE = 0xe9e8e1;
const PLASTIC = 0xdedfda;
const STEEL = 0x8f979a;
const IRON = 0x2b2f31;
const MORTAR = 0x9c948a;
const STONE = 0x77736c;
const CAP = 0xa9a59b;
const BRICKS = [0xa4553d, 0xb0614a, 0x984b36, 0xa85a44, 0xb56a50];
/** Feet reach this far into the ground: it is not level. */
const FOOT_M = -0.25;

const HALF_M = 2.5;
const EAVE_M = 2.38;
const SKIRT_M = 0.36;
/** The roof hangs between the mast and the eaves: half width and height of its rings, m. */
const ROOF = [
  [HALF_M, EAVE_M],
  [1.75, 2.72],
  [1.1, 3.14],
  [0.6, 3.64],
  [0.25, 4.14],
] as const;
const PEAK_M = 4.5;
const FAR_ROOF = [ROOF[0], ROOF[2], ROOF[4]] as const;

/** The four sides as a way right and a way out, seen from outside; the front looks along -z. */
const SIDES = [
  { right: [-1, 0, 0], out: [0, 0, -1], text: 'КВАС НА РОЗЛИВ' },
  { right: [0, 0, -1], out: [1, 0, 0], text: 'КВАС' },
  { right: [1, 0, 0], out: [0, 0, 1], text: 'КВАС НА РОЗЛИВ' },
  { right: [0, 0, 1], out: [-1, 0, 0], text: 'КВАС' },
] as const;

function tent(far: boolean): Mesh {
  const m = new Mesh();
  const roof = far ? FAR_ROOF : ROOF;
  for (const { right, out, text } of SIDES) {
    const at = (u: number, y: number, v: number): Vec3 => [
      right[0] * u + out[0] * v,
      y,
      right[2] * u + out[2] * v,
    ];
    const sheet = (...points: Vec3[]): void =>
      far ? m.face(CANVAS, ...points) : m.cloth(CANVAS, CANVAS, ...points);
    for (let i = 1; i < roof.length; i++) {
      const [low, y0] = roof[i - 1]!;
      const [high, y1] = roof[i]!;
      sheet(at(-low, y0, low), at(low, y0, low), at(high, y1, high), at(-high, y1, high));
    }
    const [last, y] = roof.at(-1)!;
    sheet(at(-last, y, last), at(last, y, last), at(0, PEAK_M, 0));
    const low = EAVE_M - SKIRT_M;
    sheet(
      at(-HALF_M, low, HALF_M),
      at(HALF_M, low, HALF_M),
      at(HALF_M, EAVE_M, HALF_M),
      at(-HALF_M, EAVE_M, HALF_M),
    );
    if (far) continue;
    const ink = HALF_M + 0.008;
    m.stroke(
      WHITE,
      at(0, low + 0.025, ink),
      [...right],
      [
        [-HALF_M + 0.02, 0],
        [HALF_M - 0.02, 0],
      ],
      0.03,
    );
    for (const stroke of strokesOf(text, 0.165))
      m.stroke(WHITE, at(0, low + 0.115, ink), [...right], stroke, 0.027);
    // Curtains tied to the posts: wide under the eaves, a hand at the ground.
    for (const side of [-1, 1]) {
      const curtain = [
        at(side * HALF_M, 0.05, HALF_M - 0.01),
        at(side * (HALF_M - 0.09), 0.05, HALF_M - 0.01),
        at(side * (HALF_M - 0.38), low + 0.02, HALF_M - 0.01),
        at(side * HALF_M, low + 0.02, HALF_M - 0.01),
      ];
      sheet(...(side < 0 ? curtain : curtain.reverse()));
    }
  }
  const post = HALF_M - 0.06;
  for (const x of [-post, post])
    for (const z of [-post, post])
      m.box(far ? CANVAS : STEEL, [x, FOOT_M, z], [0.06, EAVE_M - FOOT_M, 0.06]);
  for (const [x, z, turn] of [
    [-1.05, 0.7, 0.3],
    [1.1, 0.35, 1.1],
  ] as const)
    if (far) m.box(PLASTIC, [x, 0.68, z], [0.8, 0.05, 0.8], { yaw: turn });
    else table(m, x, z, turn);
  return m;
}

function table(m: Mesh, x: number, z: number, turn: number): void {
  const round = (r: number, y: number): Vec3[] =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (-i / 6) * Math.PI;
      return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
    });
  const [top, edge] = [round(0.45, 0.73), round(0.45, 0.69)];
  m.face(PLASTIC, ...top);
  m.face(PLASTIC, ...[...edge].reverse());
  for (let i = 0; i < 12; i++) {
    const next = (i + 1) % 12;
    m.face(PLASTIC, edge[i]!, edge[next]!, top[next]!, top[i]!);
  }
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    m.box(PLASTIC, [x + 0.27 * Math.sin(a), 0, z + 0.27 * Math.cos(a)], [0.05, 0.69, 0.05], {
      yaw: a,
    });
  }
  for (let i = 0; i < 3; i++) chair(m, x, z, turn + (i * 2 * Math.PI) / 3);
}

/** A plastic chair 0.75 m from the middle of a table, its back away from it. */
function chair(m: Mesh, x: number, z: number, yaw: number): void {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (u: number, y: number, v: number): Vec3 => [
    x + u * cos + (v + 0.72) * sin,
    y,
    z - u * sin + (v + 0.72) * cos,
  ];
  m.box(PLASTIC, at(0, 0.42, 0), [0.44, 0.035, 0.42], { yaw, bottom: true });
  m.box(PLASTIC, at(0, 0.78, 0.25), [0.44, 0.07, 0.03], { yaw, bottom: true, slant: 0.02 });
  for (const u of [-0.17, -0.057, 0.057, 0.17])
    m.box(PLASTIC, at(u, 0.45, 0.2), [0.07, 0.33, 0.025], { yaw, slant: 0.05 });
  for (const u of [-0.19, 0.19])
    for (const v of [-0.17, 0.18]) m.box(PLASTIC, at(u, 0, v), [0.04, 0.42, 0.04], { yaw });
}

const BRICK_M = 0.25;
const COURSE_M = 0.075;
const JOINT_M = 0.012;

/** A block of bricks: a body of mortar and every brick a little proud of it. */
function bricks(m: Mesh, far: boolean, [x, y, z]: Vec3, [w, h, d]: Vec3, ends: boolean): void {
  if (far) return m.box(BRICKS[0]!, [x, y, z], [w, h, d]);
  m.box(MORTAR, [x, y, z], [w - 0.01, h, d - 0.01]);
  for (const [n, { right, out }] of SIDES.entries()) {
    const along = n % 2 ? d : w;
    const deep = (n % 2 ? w : d) / 2;
    if (n % 2 && !ends) continue;
    for (let course = 0; course * COURSE_M < h - 0.01; course++)
      for (let from = course % 2 ? -BRICK_M / 2 : 0, i = 0; from < along; from += BRICK_M, i++) {
        const u0 = Math.max(0, from) - along / 2 + JOINT_M / 2;
        const u1 = Math.min(along, from + BRICK_M) - along / 2 - JOINT_M / 2;
        if (u1 - u0 < 0.03) continue;
        const at = (u: number, v: number): Vec3 => [
          x + right[0] * u + out[0] * deep,
          y + course * COURSE_M + v,
          z + right[2] * u + out[2] * deep,
        ];
        m.face(
          BRICKS[(course * 7 + i * 3 + n * 2) % BRICKS.length]!,
          at(u0, JOINT_M),
          at(u1, JOINT_M),
          at(u1, COURSE_M),
          at(u0, COURSE_M),
        );
      }
  }
}

const SECTION_M = 2.4;
const POST_M = 0.38;

function fencePost(m: Mesh, far: boolean, x: number): void {
  m.box(STONE, [x, FOOT_M, 0], [POST_M + 0.04, 0.2 - FOOT_M, POST_M + 0.04]);
  bricks(m, far, [x, 0.2, 0], [POST_M, 0.75, POST_M], true);
  m.box(CAP, [x, 0.95, 0], [POST_M + 0.08, 0.05, POST_M + 0.08], { bottom: !far });
}

/** A post and the wall to its right up to the next post. */
function fence(far: boolean): Mesh {
  const m = new Mesh();
  fencePost(m, far, -SECTION_M / 2 + POST_M / 2 + 0.04);
  const from = -SECTION_M / 2 + POST_M + 0.06;
  const to = SECTION_M / 2;
  const middle = (from + to) / 2;
  const long = to - from;
  m.box(STONE, [middle, FOOT_M, 0], [long, 0.2 - FOOT_M, 0.34]);
  bricks(m, far, [middle, 0.2, 0], [long, 0.225, 0.25], false);
  m.box(CAP, [middle, 0.425, 0], [long, 0.035, 0.3]);
  const rail = 0.028;
  for (const y of [0.52, 0.84]) m.box(IRON, [middle, y, 0], [long, rail, rail], { bottom: !far });
  const panels = 4;
  for (let i = 0; i <= panels; i++) {
    const x = from + 0.03 + ((long - 0.06) * i) / panels;
    m.box(IRON, [x, 0.46, 0], [rail, 0.38, rail]);
  }
  if (far) return m;
  // A cross in every panel with a ring where the bars meet, the same from both sides.
  const panel = (long - 0.06) / panels;
  for (let i = 0; i < panels; i++) {
    const x = from + 0.03 + panel * (i + 0.5);
    const ring = Array.from(
      { length: 11 },
      (_, k) => [0.085 * Math.cos((k * Math.PI) / 5), 0.085 * Math.sin((k * Math.PI) / 5)] as const,
    );
    for (const side of [-1, 1] as const) {
      const right: Vec3 = [side, 0, 0];
      const at: Vec3 = [x, 0.694, 0.006 * side];
      const [u, v] = [panel / 2 - 0.01, 0.15];
      for (const slope of [-1, 1])
        m.stroke(
          IRON,
          at,
          right,
          [
            [-u, -v * slope],
            [u, v * slope],
          ],
          0.018,
        );
      m.stroke(IRON, at, right, ring, 0.018);
    }
  }
  return m;
}

function endPost(far: boolean): Mesh {
  const m = new Mesh();
  fencePost(m, far, 0);
  return m;
}

const MODELS = {
  'summer-tent': tent,
  'brick-fence': fence,
  'brick-post': endPost,
  'brick-cafe': cafe,
  'concrete-pole': pole,
  'kvass-trailer': barrel,
};
for (const [name, draw] of Object.entries(MODELS)) {
  const about: LibraryJson['things'][string] = EQUIPMENT[name as keyof typeof MODELS];
  const counts: number[] = [];
  for (const far of [false, true]) {
    const mesh = draw(far);
    counts.push(mesh.count);
    const file = `${name}${far ? '_far' : ''}`;
    const glb = await mesh.glb(file, about.paint ?? '');
    writeFileSync(join(import.meta.dir, `../../../public/assets/things/cafe/${file}.glb`), glb);
    console.log(file, mesh.count, glb.length);
  }
  if (`${counts}` !== `${about.triangles}`) console.warn(`${name}: EQUIPMENT wants [${counts}]`);
}
