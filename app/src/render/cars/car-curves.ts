// Refine curved panels in the worker. Only split a complete pair of adjacent triangles, so UV
// seams, panel boundaries, glass edges and sharp creases keep the artist's original silhouette.
import { partClassByte } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';

const BODY = partClassByte('body');
const GLASS = partClassByte('glass');
const MIN_BEND_M = 0.0007;
const MAX_BEND_M = 0.006;

export function refinePanels(body: CarGeometryData): CarGeometryData {
  const { positions: p, normals: n, colours, indices, uvs } = body;
  const count = p.length / 3;
  const next = (at: number) => (at % 3 === 2 ? at - 2 : at + 1);
  const edges = new Map<number, number>();
  const cuts = new Map<number, { at: number; mid: number }>();
  const points: number[] = [];
  const directions: number[] = [];
  const tints: number[] = [];
  const coords: number[] = [];
  // Reject slivers. Moving the midpoint by less than a quarter of the shortest altitude
  // keeps both new faces on the original side even when the bend is nearly tangential.
  function room(at: number, bend: number): boolean {
    const a = 3 * indices[at]!,
      b = 3 * indices[next(at)]!,
      c = 3 * indices[next(next(at))]!;
    let ab = 0,
      ac = 0,
      bc = 0,
      dot = 0;
    for (let i = 0; i < 3; i++) {
      const u = p[b + i]! - p[a + i]!,
        v = p[c + i]! - p[a + i]!;
      ab += u * u;
      ac += v * v;
      bc += (u - v) ** 2;
      dot += u * v;
    }
    return ab * ac - dot * dot > (4 * bend) ** 2 * Math.max(ab, ac, bc);
  }
  for (let at = 0; at < indices.length; at++) {
    const a = indices[at]!,
      b = indices[next(at)]!;
    const part = colours[4 * a + 3];
    if ((part !== BODY && part !== GLASS) || colours[4 * b + 3] !== part) continue;
    const other = edges.get(b * count + a);
    if (other === undefined) {
      edges.set(a * count + b, at);
      continue;
    }
    const face = at - (at % 3),
      opposite = other - (other % 3);
    if (cuts.has(face) || cuts.has(opposite)) continue;

    // Cubic Hermite midpoint, projecting the chord onto the two tangent planes.
    let left = 0,
      right = 0,
      agreement = 0;
    for (let k = 0; k < 3; k++) {
      const chord = p[3 * b + k]! - p[3 * a + k]!;
      left += chord * n[3 * a + k]!;
      right += chord * n[3 * b + k]!;
      agreement += n[3 * a + k]! * n[3 * b + k]!;
    }
    if (agreement < 0.78 || left * right >= 0 || Math.abs(right - left) < 8 * MIN_BEND_M) continue;
    const scale = Math.min(1 / 8, MAX_BEND_M / Math.abs(right - left));
    const bend = scale * Math.abs(right - left);
    if (!room(at, bend) || !room(other, bend)) continue;
    const length = Math.sqrt(2 + 2 * agreement);
    const mid = count + points.length / 3;
    for (let k = 0; k < 3; k++) {
      const i = 3 * a + k,
        j = 3 * b + k;
      points.push((p[i]! + p[j]!) / 2 + scale * (right * n[j]! - left * n[i]!));
      directions.push((n[i]! + n[j]!) / length);
    }
    for (let k = 0; k < 4; k++)
      tints.push(Math.round((colours[4 * a + k]! + colours[4 * b + k]!) / 2));
    if (uvs) for (let k = 0; k < 2; k++) coords.push((uvs[2 * a + k]! + uvs[2 * b + k]!) / 2);
    cuts.set(face, { at, mid });
    cuts.set(opposite, { at: other, mid });
  }
  if (!cuts.size) return body;
  const split = new Uint32Array(indices.length + cuts.size * 3);
  split.set(indices);
  let tail = indices.length;
  for (const { at, mid } of cuts.values()) {
    split[next(at)] = mid;
    split[tail++] = mid;
    split[tail++] = indices[next(at)]!;
    split[tail++] = indices[next(next(at))]!;
  }
  const append = <T extends Float32Array | Uint8Array>(src: T, extra: number[]) => {
    const out = new (src.constructor as new (n: number) => T)(src.length + extra.length);
    out.set(src);
    out.set(extra, src.length);
    return out;
  };
  return {
    positions: append(p, points),
    normals: append(n, directions),
    colours: append(colours, tints),
    uvs: uvs && append(uvs, coords),
    indices: split,
    wheels: null,
  };
}
