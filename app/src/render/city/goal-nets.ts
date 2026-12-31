// The map lays the net of a goal as a closed box of `fence_mesh`. Here its mouth opens and the
// rest becomes a net one can look through. Pure, runs in the worker.
import type { PageLook } from './page-format';
import type { SourcePart } from './page-source';

export const GOAL_NET = 'goal_net';
/** `sports_goal` in tools/world-builder/map/generator/stages/24_sports_grounds.py, m. */
const GOAL_HEIGHT_M = 2.44;
const SLACK_M = 0.08;
/** The top of a goal is deeper than this, the top of a mesh fence is a few centimetres. */
const DEEP_M = 1;
/** The mouth has a post this near to both of its ends, m. */
const POST_M = 0.15;

interface Face {
  corners: number[];
  indices: number[];
}

/** Triangles that share corners; every side of a box has its own. */
function facesOf({ indices }: SourcePart): Face[] {
  const faces: Face[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const triangle = [...indices.subarray(i, i + 3)];
    let face = faces.find(({ corners }) => triangle.some(v => corners.includes(v)));
    if (!face) faces.push((face = { corners: [], indices: [] }));
    face.indices.push(...triangle);
    for (const v of triangle) if (!face.corners.includes(v)) face.corners.push(v);
  }
  return faces;
}

const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);

/** Splits the goals off the mesh fences of a tile; `looks` gets a look for them. */
export function openGoals(parts: readonly SourcePart[], looks: PageLook[]): SourcePart[] {
  const posts = parts.filter(({ material }) => material === 'fence_metal');
  const postAt = (x: number, z: number): boolean =>
    posts.some(({ positions }) => {
      for (let i = 0; i < positions.length; i += 3)
        if (Math.hypot(positions[i]! - x, positions[i + 2]! - z) < POST_M) return true;
      return false;
    });

  return parts.flatMap(part => {
    if (part.material !== 'fence_mesh') return [part];
    const { positions, normals } = part;
    const uv = new Float32Array((positions.length / 3) * 2);
    const rest: number[] = [];
    const net: number[] = [];
    for (const { corners, indices } of facesOf(part)) {
      const at = (axis: number) => corners.map(v => positions[v * 3 + axis]!);
      const [xs, ys, zs] = [at(0), at(1), at(2)] as const;
      const first = corners[0]!;
      const lies = Math.abs(normals[first * 3 + 1]!) > 0.7;
      // Across the face: along its foot, or along its longest edge when it lies.
      const ends = corners.map((_, i) => Math.hypot(xs[i]! - xs[0]!, zs[i]! - zs[0]!));
      const edges = ends.filter(length => length > 0).sort((a, b) => a - b);
      const isGoal = lies
        ? (edges[0] ?? 0) > DEEP_M
        : Math.abs(spread(ys) - GOAL_HEIGHT_M) < SLACK_M;
      if (!isGoal) {
        rest.push(...indices);
        continue;
      }
      if (!lies && corners.every((_, i) => postAt(xs[i]!, zs[i]!))) continue;
      const far = ends.indexOf(edges[lies ? edges.length - 2 : 0]!);
      const tx = (xs[far]! - xs[0]!) / ends[far]!;
      const tz = (zs[far]! - zs[0]!) / ends[far]!;
      corners.forEach((v, i) => {
        const x = xs[i]! - xs[0]!;
        const z = zs[i]! - zs[0]!;
        uv[v * 2] = x * tx + z * tz;
        uv[v * 2 + 1] = lies ? z * tx - x * tz : ys[i]! - ys[0]!;
      });
      net.push(...indices);
    }
    if (!net.length) return [part];
    const look =
      looks.push({ ...looks[part.look]!, name: GOAL_NET, colour: [0.8, 0.81, 0.8, 1] }) - 1;
    return [
      { ...part, indices: Uint32Array.from(rest) },
      { ...part, material: GOAL_NET, look, uv, indices: Uint32Array.from(net) },
    ];
  });
}
