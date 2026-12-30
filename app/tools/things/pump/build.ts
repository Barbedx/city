// bun tools/things/pump/build.ts
// The street water pump: the cast column, the lever that turns in its head, and the ice of winter.
// Drawn here from scratch after the common type of such pumps; writes public/assets/things/pump.
// Counts of triangles belong into EQUIPMENT (src/render/city/things/equipment.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Vec3 } from '../../cars/soup';
import { EQUIPMENT } from '../../../src/render/city/things/equipment';
import type { LibraryJson } from '../../../src/render/city/things/library-types';
import { CANVAS, Mesh, type Paint } from '../cafe/mesh';

const CONCRETE = 0x9b9a94;
const CONCRETE_DARK = 0x6f6f6b;
const IRON = 0x3c4043;
const ICE = 0xc3d9e4;
const ICE_LIGHT = 0xdfecf2;
/** Everything that stands on the ground reaches this deep into it, m. */
const FOOT_M = -0.25;
const SLAB_M = 0.04;

/** A bent bar in the plane x = `x`: every point is z, y and the radius there. */
function pipe(
  m: Mesh,
  paint: Paint,
  points: readonly (readonly [z: number, y: number, r: number])[],
  sides: number,
  x = 0,
): void {
  const rings = points.map(([z, y, r], i) => {
    const [az, ay] = points[Math.max(0, i - 1)]!;
    const [bz, by] = points[Math.min(points.length - 1, i + 1)]!;
    const long = Math.hypot(bz - az, by - ay);
    // Across the bar in its plane; the other way across is x.
    const [nz, ny] = [-(by - ay) / long, (bz - az) / long];
    return Array.from({ length: sides }, (_, k): Vec3 => {
      const angle = (2 * Math.PI * k) / sides;
      const [c, s] = [Math.cos(angle) * r, Math.sin(angle) * r];
      return [x + s, y + ny * c, z + nz * c];
    });
  });
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      m.face(paint, rings[i - 1]![k]!, rings[i - 1]![next]!, rings[i]![next]!, rings[i]![k]!);
    }
  m.face(paint, ...[...rings[0]!].reverse());
  m.face(paint, ...rings.at(-1)!);
}

function body(far: boolean): Mesh {
  const m = new Mesh();
  m.box(CONCRETE, [0, FOOT_M, -0.125], [0.9, SLAB_M - FOOT_M, 1.25]);
  const sides = far ? 7 : 18;
  if (far) {
    const column = [
      [SLAB_M, 0.12],
      [0.75, 0.1],
      [0.92, 0.13],
      [1.01, 0],
    ] as const;
    m.lathe(CANVAS, [0, 0, 0], 1, column, sides);
    m.box(CANVAS, [0, 0.75, -0.2], [0.07, 0.12, 0.2]);
    return m;
  }
  // The drain before the column: a shallow tray with a grate over it.
  m.box(CONCRETE_DARK, [0, SLAB_M, -0.4], [0.42, 0.006, 0.42]);
  for (let i = -3; i <= 3; i++) m.box(IRON, [i * 0.055, SLAB_M, -0.4], [0.018, 0.014, 0.4]);
  const profile = [
    [SLAB_M, 0.17],
    [0.07, 0.17],
    [0.085, 0.13],
    [0.12, 0.112],
    [0.4, 0.105],
    [0.7, 0.1],
    [0.715, 0.122],
    [0.745, 0.122],
    [0.76, 0.112],
    [0.87, 0.115],
    [0.885, 0.135],
    [0.915, 0.135],
    [0.96, 0.115],
    [0.99, 0.07],
    [1.0, 0],
  ] as const;
  m.lathe(CANVAS, [0, 0, 0], 1, profile, sides);
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI * (i / 2 + 0.25);
    m.lathe(
      IRON,
      [Math.cos(angle) * 0.148, 0, Math.sin(angle) * 0.148],
      1,
      [
        [0.07, 0.014],
        [0.085, 0.014],
        [0.0851, 0],
      ],
      6,
    );
  }
  // The spout with the lip a bucket hangs on.
  const spout = [
    [-0.09, 0.86, 0.042],
    [-0.19, 0.86, 0.038],
    [-0.245, 0.845, 0.036],
    [-0.275, 0.81, 0.035],
    [-0.28, 0.76, 0.034],
    [-0.28, 0.73, 0.04],
  ] as const;
  pipe(m, CANVAS, spout, 12);
  m.box(IRON, [0, 0.89, -0.2], [0.02, 0.028, 0.05]);
  // Cheeks of the head: the lever turns between them.
  for (const x of [-0.032, 0.032]) m.box(CANVAS, [x, 0.94, 0.05], [0.014, 0.085, 0.09]);
  return m;
}

/** Its middle is the pivot, 0.96 m over the ground: the running game turns it about x. */
function lever(far: boolean): Mesh {
  const m = new Mesh();
  if (far) {
    m.box(CANVAS, [0, 0.0, 0.24], [0.035, 0.035, 0.44]);
    return m;
  }
  const bar = [
    [0.02, 0.02, 0.017],
    [0.12, 0.035, 0.019],
    [0.3, 0.045, 0.016],
    [0.38, 0.045, 0.016],
    [0.4, 0.045, 0.024],
    [0.46, 0.045, 0.024],
    [0.475, 0.045, 0.012],
  ] as const;
  pipe(m, CANVAS, bar, 9);
  m.lathe(
    IRON,
    [0, 0.02, 0.045],
    0,
    [
      [-0.05, 0],
      [-0.0499, 0.013],
      [0.0499, 0.013],
      [0.05, 0],
    ],
    7,
  );
  return m;
}

/** What spills in a frost: a sheet over the drain, a frozen splash at the foot, icicles. */
function ice(far: boolean): Mesh {
  const m = new Mesh();
  const sheet = (x: number, z: number, r: number, h: number, sides: number, salt: number): void => {
    const rim = (share: number, y: number): Vec3[] =>
      Array.from({ length: sides }, (_, k) => {
        const angle = (-2 * Math.PI * k) / sides;
        const wave = 1 + 0.16 * Math.sin(3 * angle + salt) + 0.1 * Math.sin(5 * angle + 2 * salt);
        return [x + Math.cos(angle) * r * wave * share, y, z + Math.sin(angle) * r * wave * share];
      });
    const low = rim(1, SLAB_M + 0.001);
    const mid = rim(0.8, SLAB_M + h * 0.75);
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      m.face(ICE, low[k]!, low[next]!, mid[next]!, mid[k]!);
      m.face(ICE_LIGHT, mid[k]!, mid[next]!, [x, SLAB_M + h, z]);
    }
  };
  sheet(0.02, -0.4, 0.26, 0.026, far ? 6 : 18, 1);
  if (far) return m;
  sheet(-0.22, -0.16, 0.13, 0.018, 12, 4);
  sheet(0.24, -0.6, 0.1, 0.014, 11, 2);
  const icicle = (x: number, y: number, z: number, long: number, r: number): void =>
    m.lathe(
      ICE_LIGHT,
      [x, y, z],
      1,
      [
        [-long, 0],
        [-long * 0.55, r * 0.5],
        [0, r],
      ],
      6,
    );
  icicle(0.033, 0.75, -0.27, 0.1, 0.012);
  icicle(-0.03, 0.75, -0.262, 0.07, 0.01);
  icicle(0.012, 0.75, -0.245, 0.13, 0.011);
  icicle(0, 0.83, -0.2, 0.06, 0.009);
  return m;
}

const MODELS = { 'pump-body': body, 'pump-lever': lever, 'pump-ice': ice };
const out = join(import.meta.dir, '../../../public/assets/things/pump');
mkdirSync(out, { recursive: true });
for (const [name, draw] of Object.entries(MODELS)) {
  const about: LibraryJson['things'][string] = EQUIPMENT[name as keyof typeof MODELS];
  const counts: number[] = [];
  for (const far of [false, true]) {
    const mesh = draw(far);
    counts.push(mesh.count);
    const file = `${name}${far ? '_far' : ''}`;
    const glb = await mesh.glb(file, about.paint ?? '');
    writeFileSync(join(out, `${file}.glb`), glb);
    console.log(file, mesh.count, glb.length);
  }
  if (`${counts}` !== `${about.triangles}`) console.warn(`${name}: EQUIPMENT wants [${counts}]`);
}
