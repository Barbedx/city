// The town and the region have different elevation grids. A river triangle
// crossing their seam belongs to the town only on the inside. Keep that part
// for both the page and the surface sampled by a swimmer.
import { CITY_HALF_M } from '../horizon/land-files';
import type { SourcePart } from '../page-source';

type Point = [number, number, number];

function cut(input: Point[], axis: 0 | 2, sign: number) {
  const out: Point[] = [];
  let a = input.at(-1)!;
  for (const b of input) {
    const from = CITY_HALF_M - sign * a[axis];
    const to = CITY_HALF_M - sign * b[axis];
    if (from * to < 0) {
      const t = from / (from - to);
      const p: Point = [
        a[0] + t * (b[0] - a[0]),
        a[1] + t * (b[1] - a[1]),
        a[2] + t * (b[2] - a[2]),
      ];
      p[axis] = sign * CITY_HALF_M;
      out.push(p);
    }
    if (to >= 0) out.push(b);
    a = b;
  }
  return out;
}

export function clipTownWater(part: SourcePart): boolean {
  if (part.node !== 'static/okhtyrka/water') return false;
  const { positions: p, indices } = part;
  const outside = (i: number) => Math.max(Math.abs(p[i]!), Math.abs(p[i + 2]!)) > CITY_HALF_M;
  // No allocations for an ordinary inland river.
  let start = 0;
  while (start < p.length && !outside(start)) start += 3;
  if (start === p.length) return false;
  const point = (v: number): Point => [p[v]!, p[v + 1]!, p[v + 2]!];
  const positions: number[] = [],
    triangles: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]! * 3,
      b = indices[i + 1]! * 3,
      c = indices[i + 2]! * 3;
    // The tile worker has already collapsed distant copies in place.
    if (a === b || b === c || a === c) continue;
    let polygon = [point(a), point(b), point(c)];
    if (outside(a) || outside(b) || outside(c)) {
      for (const axis of [0, 2] as const) polygon = cut(cut(polygon, axis, 1), axis, -1);
    }
    if (polygon.length < 3) continue;
    const base = positions.length / 3;
    for (const v of polygon) positions.push(...v);
    for (let k = 2; k < polygon.length; k++) triangles.push(base, base + k - 1, base + k);
  }
  part.positions = Float32Array.from(positions);
  part.indices = Uint32Array.from(triangles);
  part.uv = null;
  return true;
}
