// The upper side of cars and yard things: how high one stands anywhere on them. Pure.

/** Highest point over each cell of a model, m above its foot; NaN = nothing there. */
export interface TopShape {
  /** Smallest corner in the axes of the model: x to the right, z to the back, m. */
  x0: number;
  z0: number;
  cell: number;
  nx: number;
  nz: number;
  tops: Float32Array;
}

/** Something that stands in the street and can carry a person. */
export interface TopBody {
  shape: TopShape;
  x: number;
  y: number;
  z: number;
  /** Zero looks to -z. */
  yaw: number;
  /** Rise per metre towards the back and to the right. */
  tiltZ?: number;
  tiltX?: number;
  /** Drawn larger than its model. */
  sx?: number;
  sy?: number;
  sz?: number;
  /** How far in from its side the upper edge may lie: a car narrows towards its roof, m. */
  rimM: number;
  /** Leaves or film: it has a height, but carries nobody. */
  weak?: boolean;
  /** Nobody climbs what drives. */
  moving?: boolean;
}

export type VisitTops = (
  x: number,
  z: number,
  reach: number,
  visit: (body: TopBody) => void,
) => void;

/** One side of a body: its middle, the unit normal to the outside, half its width. */
export interface Face {
  x: number;
  z: number;
  nx: number;
  nz: number;
  half: number;
}

/** `point(i)` writes corner `i` of the triangles, three in a row, into `out`. */
export function shapeOf(
  corners: number,
  point: (i: number, out: Float64Array) => void,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  cell: number,
): TopShape {
  const nx = Math.max(1, Math.round((x1 - x0) / cell));
  const nz = Math.max(1, Math.round((z1 - z0) / cell));
  const tops = new Float32Array(nx * nz).fill(NaN);
  const raise = (ix: number, iz: number, y: number): void => {
    if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return;
    const i = iz * nx + ix;
    if (!(tops[i]! >= y)) tops[i] = y;
  };
  const [a, b, c] = [new Float64Array(3), new Float64Array(3), new Float64Array(3)];
  for (let i = 0; i + 2 < corners; i += 3) {
    point(i, a);
    point(i + 1, b);
    point(i + 2, c);
    for (const p of [a, b, c])
      raise(Math.floor((p[0]! - x0) / cell), Math.floor((p[2]! - z0) / cell), p[1]!);
    const den = (b[0]! - a[0]!) * (c[2]! - a[2]!) - (c[0]! - a[0]!) * (b[2]! - a[2]!);
    if (Math.abs(den) < 1e-9) continue;
    const from = (k: number, o: number): number =>
      Math.max(0, Math.floor((Math.min(a[k]!, b[k]!, c[k]!) - o) / cell));
    const to = (k: number, o: number): number =>
      Math.floor((Math.max(a[k]!, b[k]!, c[k]!) - o) / cell);
    for (let iz = from(2, z0); iz <= Math.min(nz - 1, to(2, z0)); iz++)
      for (let ix = from(0, x0); ix <= Math.min(nx - 1, to(0, x0)); ix++) {
        const px = x0 + (ix + 0.5) * cell - a[0]!;
        const pz = z0 + (iz + 0.5) * cell - a[2]!;
        const u = (px * (c[2]! - a[2]!) - (c[0]! - a[0]!) * pz) / den;
        const v = ((b[0]! - a[0]!) * pz - px * (b[2]! - a[2]!)) / den;
        if (u < 0 || v < 0 || u + v > 1) continue;
        raise(ix, iz, a[1]! + u * (b[1]! - a[1]!) + v * (c[1]! - a[1]!));
      }
  }
  return { x0, z0, cell, nx, nz, tops };
}

/** Height of the upper side at (x, z), as smooth as the model; null beside it. */
export function topOf(body: TopBody, x: number, z: number): number | null {
  const { shape, yaw, sx = 1, sy = 1, sz = 1, tiltX = 0, tiltZ = 0 } = body;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const dx = x - body.x;
  const dz = z - body.z;
  const right = dx * cos - dz * sin;
  const back = dx * sin + dz * cos;
  const { x0, z0, cell, nx, nz, tops } = shape;
  const u = (right / sx - x0) / cell;
  const v = (back / sz - z0) / cell;
  if (!(u >= 0 && v >= 0 && u <= nx && v <= nz)) return null;
  // Between the middles of the four cells around, without those that are empty.
  const fu = u - 0.5;
  const fv = v - 0.5;
  let sum = 0;
  let weight = 0;
  for (let k = 0; k < 4; k++) {
    const ix = Math.floor(fu) + (k & 1);
    const iz = Math.floor(fv) + (k >> 1);
    const w = (1 - Math.abs(fu - ix)) * (1 - Math.abs(fv - iz));
    const top = tops[Math.min(nz - 1, Math.max(0, iz)) * nx + Math.min(nx - 1, Math.max(0, ix))]!;
    if (w <= 0 || Number.isNaN(top)) continue;
    sum += top * w;
    weight += w;
  }
  return weight < 0.5 ? null : body.y + (sum / weight) * sy + right * tiltX + back * tiltZ;
}

/** The four sides of the box round a body. */
export function facesOf(body: TopBody): Face[] {
  const { shape, yaw, sx = 1, sz = 1 } = body;
  const hx = (shape.nx * shape.cell * sx) / 2;
  const hz = (shape.nz * shape.cell * sz) / 2;
  const mx = shape.x0 * sx + hx;
  const mz = shape.z0 * sz + hz;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return [
    [1, 0, hx, hz],
    [-1, 0, hx, hz],
    [0, 1, hz, hx],
    [0, -1, hz, hx],
  ].map(([lx, lz, deep, half]) => {
    const px = mx + lx! * deep!;
    const pz = mz + lz! * deep!;
    return {
      x: body.x + px * cos + pz * sin,
      z: body.z - px * sin + pz * cos,
      nx: lx! * cos + lz! * sin,
      nz: -lx! * sin + lz! * cos,
      half: half!,
    };
  });
}

/** Half of the diagonal of a body on the ground, and more where its foot is not in the middle, m. */
export const reachOf = ({ shape: { x0, z0, cell, nx, nz }, sx = 1, sz = 1 }: TopBody): number =>
  Math.hypot(Math.max(-x0, x0 + nx * cell) * sx, Math.max(-z0, z0 + nz * cell) * sz);
