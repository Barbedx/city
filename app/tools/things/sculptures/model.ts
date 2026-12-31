// One figure as the game gets it: corners, normals and colours of the close or the far model.
import { skyAccess } from '../../cars/visibility';
import type { Triangle } from '../../cars/soup';
import { carve, engrave, inPieces, setBeads, type Skin } from './carve';
import { FIGURES } from './figures';
import { FOOT_M, LIFT_M } from './shapes';
import type { Vec3 } from './vector';

/** All triangles of a figure. A phone shows the far model from a few steps on: it keeps its eyes. */
const MOST = { near: 1500, far: 450 } as const;
/** Corners around a bead. */
const AROUND = { near: 8, far: 5 } as const;
/** Light that reaches a corner the sky does not see. */
const DARKEST = 0.4;
const AIR_M = 0.05;

export interface Model {
  positions: Vec3[];
  normals: Vec3[];
  /** Linear, with the light of the sky in it. */
  colours: Vec3[];
  indices: number[];
}

const linear = (hex: number): Vec3 =>
  [16, 8, 0].map(shift => {
    const v = ((hex >> shift) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as Vec3;

const strokeTriangles = (lines: readonly { line: readonly unknown[] }[]): number =>
  lines.reduce((sum, { line }) => sum + 2 * (line.length - 1), 0);

function light(skin: Skin): Float32Array {
  const triangles: Triangle[] = [];
  for (let i = 0; i < skin.indices.length; i += 3)
    triangles.push({
      corners: [0, 1, 2].map(k => {
        const at = skin.indices[i + k]!;
        return { p: skin.positions[at]!, n: skin.normals[at]!, uv: [0, 0] };
      }) as Triangle['corners'],
      material: 'wood',
      image: -1,
    });
  return Float32Array.from(skyAccess(triangles, skin.positions, skin.normals));
}

export async function modelOf(name: keyof typeof FIGURES, far: boolean): Promise<Model> {
  const { field, reach, beads, wood, ...rest } = FIGURES[name](far);
  const strokes = rest.strokes.map(inPieces);
  const [x, y, z] = reach;
  const level = far ? 'far' : 'near';
  const around = AROUND[level];
  const counted = (far ? 0 : strokeTriangles(strokes)) + beads.length * (around * 5 - 2);
  const skin = await carve(
    field,
    [-x - AIR_M, FOOT_M - AIR_M, -z - AIR_M],
    [x + AIR_M, y + AIR_M, z + AIR_M],
    MOST[level] - counted,
    level,
  );
  if (!far) engrave(skin, field, strokes);
  setBeads(skin, beads, around);
  const open = light(skin);
  const base = linear(wood);
  return {
    ...skin,
    positions: skin.positions.map(([px, py, pz]): Vec3 => [px, py + LIFT_M, pz]),
    colours: skin.tones.map((tone, i) => {
      const shade = tone * (DARKEST + (1 - DARKEST) * open[i]!);
      return base.map(v => Math.min(1, v * shade)) as Vec3;
    }),
  };
}
