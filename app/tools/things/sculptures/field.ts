// Solid shapes as distance fields: a figure is what is left of the log. x is its left hand, y is up,
// the front looks along -z; metres. Negative inside.
export type Field = (x: number, y: number, z: number) => number;
export type Point = readonly [number, number, number];

export function ball([cx, cy, cz]: Point, r: number | Point): Field {
  const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
  return (x, y, z) => {
    const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
    const near = Math.hypot(a, b, c);
    const slope = Math.hypot(a / rx, b / ry, c / rz);
    return slope < 1e-9 ? -Math.min(rx, ry, rz) : (near * (near - 1)) / slope;
  };
}

/** A round bar whose radius goes from `ra` at `a` to `rb` at `b`. */
export function limb(a: Point, b: Point, ra: number, rb = ra): Field {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / long));
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t;
  };
}

/** Bars from point to point with a radius at each. */
export const chain = (...points: readonly (readonly [Point, number])[]): Field =>
  join(...points.slice(1).map(([to, r], i) => limb(points[i]![0], to, points[i]![1], r)));

/** An upright drum, `deep` times as deep as it is wide. */
export function drum([cx, y0, cz]: Point, y1: number, r0: number, r1 = r0, deep = 1): Field {
  return (x, y, z) => {
    const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
    const side = Math.hypot(x - cx, (z - cz) / deep) - r0 - (r1 - r0) * t;
    const end = Math.max(y0 - y, y - y1);
    return Math.min(Math.max(side, end), 0) + Math.hypot(Math.max(side, 0), Math.max(end, 0));
  };
}

export const join =
  (...fields: Field[]): Field =>
  (x, y, z) => {
    let least = Infinity;
    for (const field of fields) least = Math.min(least, field(x, y, z));
    return least;
  };

/** Joined with a hollow of about `k` where the shapes meet. */
export const blend =
  (k: number, ...fields: Field[]): Field =>
  (x, y, z) => {
    let sum = Infinity;
    for (const field of fields) {
      const d = field(x, y, z);
      const near = Math.max(0, k - Math.abs(sum - d)) / k;
      sum = Math.min(sum, d) - (near * near * k) / 4;
    }
    return sum;
  };

/** `body` without `tool`; the edges are rounded by `k`. */
export const cut =
  (k: number, body: Field, ...tools: Field[]): Field =>
  (x, y, z) => {
    let left = body(x, y, z);
    for (const tool of tools) {
      const d = -tool(x, y, z);
      const near = Math.max(0, k - Math.abs(left - d)) / k;
      left = Math.max(left, d) + (near * near * k) / 4;
    }
    return left;
  };

/** The same on both sides of the figure. */
export const both =
  (field: Field): Field =>
  (x, y, z) =>
    field(Math.abs(x), y, z);
