import type { createBuildingLookup } from './helicopter-buildings';

interface Point {
  x: number;
  y: number;
  z: number;
}
/** Clear fraction of the segment, 0..1, leaving `margin` metres on every face. */
export type WallLimit = (from: Point, to: Point, margin: number) => number;

/** Clip against the half-spaces of each nearby convex prism. Unlike sampling the segment,
 * this catches even a thin corner between the player and a clear endpoint. */
export function buildingSweep(near: ReturnType<typeof createBuildingLookup>): WallLimit {
  return (from, to, margin) => {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      dz = to.z - from.z;
    const minX = Math.min(from.x, to.x) - margin,
      maxX = Math.max(from.x, to.x) + margin;
    const minZ = Math.min(from.z, to.z) - margin,
      maxZ = Math.max(from.z, to.z) + margin;
    let clear = 1;
    near(
      (from.x + to.x) / 2,
      (from.z + to.z) / 2,
      Math.max(maxX - minX, maxZ - minZ) / 2,
      ({ quad, base, top }) => {
        if (
          !clear ||
          quad.maxX < minX ||
          quad.minX > maxX ||
          quad.maxZ < minZ ||
          quad.minZ > maxZ ||
          Math.min(from.y, to.y) > top + margin ||
          Math.max(from.y, to.y) < base - margin
        )
          return;
        let enter = 0,
          leave = clear;
        if (dy !== 0) {
          const floor = (base - margin - from.y) / dy,
            roof = (top + margin - from.y) / dy;
          enter = Math.max(enter, Math.min(floor, roof));
          leave = Math.min(leave, Math.max(floor, roof));
        }
        const c = quad.corners;
        for (let i = 0; i < 8; i += 2) {
          const j = (i + 2) % 8;
          const ex = c[j]! - c[i]!,
            ez = c[j + 1]! - c[i + 1]!;
          // CCW: inside is left of the edge. Offset perpendicular to it, not along the view.
          const start =
            ex * (from.z - c[i + 1]!) - ez * (from.x - c[i]!) + margin * Math.hypot(ex, ez);
          const delta = ex * dz - ez * dx;
          if (delta > 0) enter = Math.max(enter, -start / delta);
          else if (delta < 0) leave = Math.min(leave, -start / delta);
          else if (start < 0) return;
          if (enter >= leave) return;
        }
        clear = enter;
      },
    );
    return clear;
  };
}
