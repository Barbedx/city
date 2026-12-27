// The region stores the walls and the top of a house in separate material
// batches. Fit a ridge only where both agree on an isolated rectangular house.
// Keep the highest point at the height in drive.json. Pure tile worker work.
import { VILLAGE_WALL } from './facade-contract';
import type { SourcePart } from './page-source';

const ROOF = /^region_roof_[a-d]$/;
const KEY_STRIDE = 100_000;
const JOIN_M = 0.12;
const PLANAR_M = 0.09;
const MIN_WIDTH_M = 2.8;
const MAX_WIDTH_M = 17;
const MAX_LENGTH_M = 27;
const MIN_HEIGHT_M = 3.3;
const MAX_HEIGHT_M = 7.5;
const MIN_WALL_M = 3.06;
const EAVE_M = 0.24;
/** A small lip to close the joint after the page packs heights to centimetres. */
const LAP_M = 0.025;
const BOARD_M = 0.107;
const HIP_SHARE = 0.37;
const GABLE_SHARE = 0.12;
const MAX_RISE_M = 2.65;
const RISE_PER_WIDTH = 0.31;
const CONTOUR_ERROR_M = 0.38;
const SQUARE_COS = 0.075;

type Point = [number, number, number];
type Vertex = { p: Float32Array; i: number; neighbour: number };
const key = (x: number, z: number) => Math.round(x) * KEY_STRIDE + Math.round(z);
const width = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Each corner of a detached house belongs to two upright side quads. */
function wallsOf(parts: readonly SourcePart[]) {
  const cells = new Map<number, Vertex[]>();
  for (const part of parts) {
    if (!VILLAGE_WALL.test(part.material) || part.uv) continue;
    const { positions: p, indices } = part;
    // A row of attached houses can have four corners on an apparent
    // rectangle. Only a complete ring of horizontal wall edges is safe.
    const neighbours = new Int32Array(p.length / 3).fill(-1);
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j]!,
          b = indices[i + ((j + 1) % 3)]!;
        if (Math.abs(p[3 * a + 1]! - p[3 * b + 1]!) >= PLANAR_M) continue;
        neighbours[a] = 3 * b;
        neighbours[b] = 3 * a;
      }
    }
    for (let i = 0; i < p.length; i += 3) {
      const k = key(p[i]!, p[i + 2]!);
      let group = cells.get(k);
      if (!group) cells.set(k, (group = []));
      group.push({ p, i, neighbour: neighbours[i / 3]! });
    }
  }
  return ([x, y, z]: Point) => {
    const top: Vertex[] = [];
    const base: number[] = [];
    const k = key(x, z);
    for (let ix = -1; ix <= 1; ix++)
      for (let iz = -1; iz <= 1; iz++) {
        const group = cells.get(k + ix * KEY_STRIDE + iz);
        if (!group) continue;
        for (const v of group) {
          const { p, i } = v;
          if ((p[i]! - x) ** 2 + (p[i + 2]! - z) ** 2 > JOIN_M ** 2) continue;
          if (Math.abs(p[i + 1]! - y) < PLANAR_M) top.push(v);
          else base.push(p[i + 1]!);
        }
      }
    if (top.length !== 2 || base.length !== 2 || Math.abs(base[0]! - base[1]!) > PLANAR_M)
      return null;
    return { top, base: base[0]! };
  };
}

function rectangle(p: Float32Array, ids: SourcePart['indices'], uses: Uint16Array, i: number) {
  const first = [ids[i]!, ids[i + 1]!, ids[i + 2]!];
  const second = [ids[i + 3]!, ids[i + 4]!, ids[i + 5]!];
  const shared = first.filter(v => second.includes(v));
  if (shared.length !== 2) return null;
  // Do not change just two triangles within a larger roof.
  for (let k = i; k < i + 6; k++) {
    const v = ids[k]!;
    if (uses[v] !== (shared.includes(v) ? 2 : 1)) return null;
  }
  const point = (v: number): Point => [p[3 * v]!, p[3 * v + 1]!, p[3 * v + 2]!];
  const a = point(shared[0]!),
    c = point(shared[1]!);
  const b = point(first.find(v => !shared.includes(v))!),
    d = point(second.find(v => !shared.includes(v))!);
  const corners = [a, b, c, d];
  if (corners.some(q => Math.abs(q[1] - a[1]) > PLANAR_M)) return null;
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    ex = d[0] - a[0],
    ez = d[2] - a[2];
  const u = Math.hypot(dx, dz),
    v = Math.hypot(ex, ez);
  const span = Math.min(u, v),
    length = Math.max(u, v);
  if (
    span < MIN_WIDTH_M ||
    span > MAX_WIDTH_M ||
    length > MAX_LENGTH_M ||
    Math.abs(dx * ex + dz * ez) > SQUARE_COS * span * length ||
    Math.hypot(c[0] - d[0] - dx, c[2] - d[2] - dz) > CONTOUR_ERROR_M
  )
    return null;
  // Counterclockwise as seen from above, beginning with a long edge.
  if (dz * ex - dx * ez < 0) corners.reverse();
  if (width(corners[0]!, corners[1]!) < width(corners[0]!, corners[3]!))
    corners.push(corners.shift()!);
  return { corners, span, length };
}

export function pitchVillageRoofs(parts: readonly SourcePart[]) {
  if (!parts.some(part => ROOF.test(part.material))) return;
  const walls = wallsOf(parts);
  for (const part of parts) {
    if (!ROOF.test(part.material) || part.ambient || part.uv) continue;
    const { indices: ids, positions: p } = part;
    const uses = new Uint16Array(p.length / 3);
    for (const v of ids) uses[v]!++;
    const vertices = [...p],
      normals = [...part.normals],
      indices: number[] = [];
    const face = (a: Point, b: Point, c: Point, d?: Point) => {
      const first = vertices.length / 3;
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = b[2] - a[2];
      const vx = c[0] - a[0],
        vy = c[1] - a[1],
        vz = c[2] - a[2];
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, ny, nz);
      for (const q of d ? [a, b, c, d] : [a, b, c]) {
        vertices.push(...q);
        normals.push(nx / length, ny / length, nz / length);
      }
      indices.push(first, first + 1, first + 2);
      if (d) indices.push(first, first + 2, first + 3);
    };
    for (let i = 0; i < ids.length; i += 3) {
      const roof = i + 5 < ids.length ? rectangle(p, ids, uses, i) : null;
      const sides = roof?.corners.map(walls);
      const top = roof?.corners[0]?.[1] ?? 0;
      const height = sides ? top - Math.max(...sides.map(side => side?.base ?? Infinity)) : 0;
      const closed = sides?.every((side, k) =>
        side?.top.some(a => sides[(k + 1) % 4]?.top.some(b => a.p === b.p && a.neighbour === b.i)),
      );
      if (!roof || !sides || !closed || height < MIN_HEIGHT_M || height > MAX_HEIGHT_M) {
        indices.push(ids[i]!, ids[i + 1]!, ids[i + 2]!);
        continue;
      }
      const { corners, span, length } = roof;
      const rise = Math.min(span * RISE_PER_WIDTH, height - MIN_WALL_M, MAX_RISE_M);
      const eave = top - rise;
      // The walls and roof use different quantisation boxes in the map.
      // Weld only the top ring. The footprint stays where the survey put it.
      sides.forEach((side, k) => {
        const corner = corners[k]!;
        for (const { p, i } of side!.top) {
          p[i] = corner[0];
          p[i + 1] = eave + LAP_M;
          p[i + 2] = corner[2];
        }
      });
      const [a, b, c, d] = corners as [Point, Point, Point, Point];
      const traditional = Math.round(a[0] + a[2]) % 2 === 0;
      const hip = Math.min(HIP_SHARE, (span * (traditional ? HIP_SHARE : GABLE_SHARE)) / length);
      const peak = (p: Point, q: Point, r: Point, s: Point): Point => [
        (p[0] + q[0] + (r[0] + s[0] - p[0] - q[0]) * hip) / 2,
        top,
        (p[2] + q[2] + (r[2] + s[2] - p[2] - q[2]) * hip) / 2,
      ];
      const left = peak(a, d, b, c),
        right = peak(b, c, a, d);
      // Extend along the rafters, so every slope passes through its wall
      // plate even when the two hips are much steeper than the sides.
      const extended = corners.map(([x, _, z], k): Point => {
        const ridge = k === 0 || k === 3 ? left : right;
        const r = (2 * EAVE_M) / span;
        return [x + (x - ridge[0]) * r, eave - rise * r, z + (z - ridge[2]) * r];
      });
      const [u, v, w, q] = extended as [Point, Point, Point, Point];
      face(u, v, right, left);
      face(v, w, right);
      face(w, q, left, right);
      face(q, u, left);
      // Thin fascia on the two long sides. Its vertical normal catches
      // little sunlight and gives the roof a readable edge from the street.
      const below = ([x, y, z]: Point): Point => [x, y - BOARD_M, z];
      face(u, below(u), below(v), v);
      face(w, below(w), below(q), q);
      i += 3;
    }
    if (vertices.length === p.length) continue;
    part.positions = Float32Array.from(vertices);
    part.normals = Float32Array.from(normals);
    part.indices =
      vertices.length / 3 > 65535 ? Uint32Array.from(indices) : Uint16Array.from(indices);
  }
}
