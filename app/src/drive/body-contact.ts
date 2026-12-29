// A car against a tight building part. Test both car axes and every edge normal of the part.
import type { GroundBox } from './city-collision';
import type { ConvexQuad } from './drive-parts';

/** Ignore round-off at a resting contact, m. */
export const CONTACT_EPS_M = 1e-9;

export function resolveBodyQuad(
  body: GroundBox,
  quad: ConvexQuad,
  out: { x: number; z: number },
): boolean {
  const c = quad.corners;
  let depth = Infinity,
    nx = 0,
    nz = 0;
  for (let axis = -2; axis < 4; axis++) {
    let ax = axis === -2 ? body.ux : body.vx;
    let az = axis === -2 ? body.uz : body.vz;
    if (axis >= 0) {
      const i = axis * 2,
        j = (i + 2) % 8;
      ax = c[j + 1]! - c[i + 1]!;
      az = c[i]! - c[j]!;
      const length = Math.hypot(ax, az);
      if (!length) continue; // Triangles repeat their last corner.
      ax /= length;
      az /= length;
    }
    const reach =
      body.hu * Math.abs(ax * body.ux + az * body.uz) +
      body.hv * Math.abs(ax * body.vx + az * body.vz);
    let min = Infinity,
      max = -Infinity;
    for (let i = 0; i < 8; i += 2) {
      const d = (c[i]! - body.cx) * ax + (c[i + 1]! - body.cz) * az;
      min = Math.min(min, d);
      max = Math.max(max, d);
    }
    // Compare both exits, including when one projection contains the other.
    const away = reach - min,
      toward = reach + max;
    const overlap = Math.min(away, toward);
    if (overlap <= CONTACT_EPS_M) return false;
    if (overlap < depth) {
      depth = overlap;
      nx = away < toward ? -ax : ax;
      nz = away < toward ? -az : az;
    }
  }
  out.x = body.cx + nx * depth;
  out.z = body.cz + nz * depth;
  return true;
}

/** Corner touching a wall, or middle of the face for a square hit. */
export function wallPoint(box: GroundBox, nx: number, nz: number) {
  const side = (d: number) => (Math.abs(d) < 1e-6 ? 0 : Math.sign(d));
  const u = box.hu * side(nx * box.ux + nz * box.uz);
  const v = box.hv * side(nx * box.vx + nz * box.vz);
  return { x: box.ux * u + box.vx * v, z: box.uz * u + box.vz * v };
}
