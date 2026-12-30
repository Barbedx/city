// Cuts a figure out of its field: a fine skin first, then as few triangles as its budget allows, and
// on them the strokes of the chisel.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { add, cross, dot, scale, sub, unit, type Vec3 } from './vector';
import type { Field, Point } from './field';

/** Side of a cell of the fine skin, m. */
const CELL_M = 0.016;
/** How much a turned normal counts against a moved corner when triangles are merged. */
const NORMAL_WEIGHT = { near: 0.16, far: 0.04 } as const;
/** Cuts lie this far before the skin, or they would flicker in it. */
const PROUD_M = 0.006;
/** A longer piece of a stroke would dive into the skin between its ends, m. */
const PIECE_M = 0.05;

export interface Skin {
  positions: Vec3[];
  normals: Vec3[];
  /** Light of the wood there: 1 = its own colour. */
  tones: number[];
  /** Three corners per triangle, counter-clockwise from outside. */
  indices: number[];
}

export function normalOf(field: Field, [x, y, z]: Point, e = 0.004): Vec3 {
  return unit([
    field(x + e, y, z) - field(x - e, y, z),
    field(x, y + e, z) - field(x, y - e, z),
    field(x, y, z + e) - field(x, y, z - e),
  ]);
}

/** Surface nets: a corner in every cell the surface passes, a face over every edge it crosses. */
function fineSkin(field: Field, low: Point, high: Point): { positions: Vec3[]; indices: number[] } {
  const size = low.map((v, i) => Math.ceil((high[i]! - v) / CELL_M) + 1) as Vec3;
  const at = (i: number, j: number, k: number): number => i + size[0] * (j + size[1] * k);
  const place = (i: number, j: number, k: number): Vec3 => [
    low[0] + i * CELL_M,
    low[1] + j * CELL_M,
    low[2] + k * CELL_M,
  ];
  const values = new Float32Array(size[0] * size[1] * size[2]);
  for (let k = 0; k < size[2]; k++)
    for (let j = 0; j < size[1]; j++)
      for (let i = 0; i < size[0]; i++) values[at(i, j, k)] = field(...place(i, j, k));
  const positions: Vec3[] = [];
  const corner = new Int32Array(values.length).fill(-1);
  for (let k = 0; k + 1 < size[2]; k++)
    for (let j = 0; j + 1 < size[1]; j++)
      for (let i = 0; i + 1 < size[0]; i++) {
        let sum: Vec3 = [0, 0, 0];
        let n = 0;
        for (let a = 0; a < 8; a++)
          for (const step of [1, 2, 4]) {
            if (a & step) continue;
            const from = [i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2)] as const;
            const b = a | step;
            const to = [i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2)] as const;
            const [va, vb] = [values[at(...from)]!, values[at(...to)]!];
            if (va < 0 === vb < 0) continue;
            const p = place(...from);
            sum = add(sum, add(p, scale(sub(place(...to), p), va / (va - vb))));
            n++;
          }
        if (!n) continue;
        corner[at(i, j, k)] = positions.push(scale(sum, 1 / n)) - 1;
      }
  const indices: number[] = [];
  const steps = [1, size[0], size[0] * size[1]] as const;
  for (let k = 1; k + 1 < size[2]; k++)
    for (let j = 1; j + 1 < size[1]; j++)
      for (let i = 1; i + 1 < size[0]; i++) {
        const here = at(i, j, k);
        for (let axis = 0; axis < 3; axis++) {
          const inside = values[here]! < 0;
          if (inside === values[here + steps[axis]!]! < 0) continue;
          const [u, v] = [steps[(axis + 1) % 3]!, steps[(axis + 2) % 3]!];
          const [a, b, c, d] = [here - u - v, here - v, here, here - u].map(n => corner[n]!) as [
            number,
            number,
            number,
            number,
          ];
          if (inside) indices.push(a, b, c, a, c, d);
          else indices.push(a, c, b, a, d, c);
        }
      }
  return { positions, indices };
}

/** Hollows are dark with dirt and moss, edges are bleached by the sun. */
function toneAt(field: Field, p: Vec3, n: Vec3): number {
  let hollow = 0;
  for (const far of [0.03, 0.07]) {
    const seen = field(...add(p, scale(n, far))) / far;
    const under = -field(...sub(p, scale(n, far))) / far;
    hollow += Math.max(0, 1 - seen) * 1.1 - Math.max(0, 1 - under) * 0.35;
  }
  return Math.min(1.22, Math.max(0.35, 1 - hollow * 0.5));
}

export async function carve(
  field: Field,
  low: Point,
  high: Point,
  triangles: number,
  level: keyof typeof NORMAL_WEIGHT,
): Promise<Skin> {
  await MeshoptSimplifier.ready;
  const fine = fineSkin(field, low, high);
  const normals = fine.positions.map(p => normalOf(field, p));
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(fine.indices),
    Float32Array.from(fine.positions.flat()),
    3,
    Float32Array.from(normals.flat()),
    3,
    [0, 1, 2].map(() => NORMAL_WEIGHT[level]),
    null,
    triangles * 3,
    1,
  );
  const skin: Skin = { positions: [], normals: [], tones: [], indices: [] };
  const renamed = new Map<number, number>();
  for (const from of kept) {
    let to = renamed.get(from);
    if (to === undefined) {
      const [p, n] = [fine.positions[from]!, normals[from]!];
      renamed.set(from, (to = skin.positions.push(p) - 1));
      skin.normals.push(n);
      skin.tones.push(toneAt(field, p, n));
    }
    skin.indices.push(to);
  }
  return skin;
}

/** Where a ray from `from` along `way` meets the triangles of a skin first. */
function hit(skin: Skin, count: number, from: Vec3, way: Vec3): number {
  let first = Infinity;
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => skin.positions[skin.indices[i + k]!]!) as [
      Vec3,
      Vec3,
      Vec3,
    ];
    const [ab, ac] = [sub(b, a), sub(c, a)];
    const h = cross(way, ac);
    const det = dot(ab, h);
    if (det < 1e-12) continue;
    const s = sub(from, a);
    const u = dot(s, h) / det;
    const q = cross(s, ab);
    const v = dot(way, q) / det;
    const t = dot(ac, q) / det;
    if (u >= 0 && v >= 0 && u + v <= 1 && t > 0) first = Math.min(first, t);
  }
  return first;
}

/** A stroke of the chisel: points near the surface, widest in the middle, sharp at open ends. */
export interface Stroke {
  line: readonly Point[];
  width: number;
  tone?: number;
  closed?: boolean;
}

/** The same stroke in pieces short enough to follow the skin. */
export const inPieces = (stroke: Stroke): Stroke => ({
  ...stroke,
  line: stroke.line.flatMap((to, i): Point[] => {
    if (!i) return [to];
    const from = stroke.line[i - 1]!;
    const n = Math.ceil(Math.hypot(...sub([...to], [...from])) / PIECE_M);
    return Array.from({ length: n }, (_, k) =>
      add([...from], scale(sub([...to], [...from]), (k + 1) / n)),
    );
  }),
});

/** Lays the strokes on the skin as dark ribbons: a cut of a few millimetres is only its shadow. */
export function engrave(skin: Skin, field: Field, strokes: readonly Stroke[]): void {
  const count = skin.indices.length;
  for (const { line, width, tone = 0.3, closed } of strokes) {
    const middles = line.map((p): { p: Vec3; n: Vec3 } => {
      const n = normalOf(field, p, 0.02);
      const from = add([...p], scale(n, 0.12));
      const t = hit(skin, count, from, scale(n, -1));
      if (t > 0.3) throw new Error(`A stroke misses the figure at ${p}`);
      return { p: add(from, scale(n, PROUD_M - t)), n };
    });
    const pairs = middles.map(({ p, n }, i) => {
      const last = middles.length - 1;
      const before = middles[closed ? (i + last) % last : Math.max(0, i - 1)]!.p;
      const after = middles[closed ? (i + 1) % last : Math.min(last, i + 1)]!.p;
      const side = unit(cross(n, sub(after, before)));
      const share = closed ? 1 : i === 0 || i === last ? 0.12 : 1;
      return [-1, 1].map(s => {
        skin.normals.push(n);
        skin.tones.push(tone);
        return skin.positions.push(add(p, scale(side, (s * share * width) / 2))) - 1;
      }) as [number, number];
    });
    for (let i = 1; i < pairs.length; i++) {
      const [[a, b], [c, d]] = [pairs[i - 1]!, pairs[i]!];
      skin.indices.push(a, c, d, a, d, b);
    }
  }
}

/** A small round thing of its own, an eye or a nose: too fine for the triangles of the log. */
export interface Bead {
  at: Point;
  r: number | Point;
  tone: number;
}

export function setBeads(skin: Skin, beads: readonly Bead[], around: number): void {
  for (const { at, r, tone } of beads) {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
    // Rings about the z axis: the pole looks forward, the back is inside the log.
    const rings = [0.45, 1.0, 1.55].map(a =>
      Array.from({ length: around }, (_, i) => {
        const b = (2 * Math.PI * i) / around;
        const n: Vec3 = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), -Math.cos(a)];
        skin.normals.push(unit([n[0] / rx, n[1] / ry, n[2] / rz]));
        skin.tones.push(tone);
        return skin.positions.push([at[0] + rx * n[0], at[1] + ry * n[1], at[2] + rz * n[2]]) - 1;
      }),
    );
    for (let i = 0; i < around; i++) {
      const next = (i + 1) % around;
      for (let k = 1; k < rings.length; k++) {
        const [a, b, c, d] = [
          rings[k - 1]![i]!,
          rings[k - 1]![next]!,
          rings[k]![next]!,
          rings[k]![i]!,
        ];
        skin.indices.push(a, b, c, a, c, d);
      }
      if (i > 1) skin.indices.push(rings[0]![0]!, rings[0]![i]!, rings[0]![i - 1]!);
    }
  }
}
