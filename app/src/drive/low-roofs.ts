// The roofs one can climb, as they are drawn: slopes, eaves and porches that no collider row knows.
// The tile workers collect the triangles, the game asks for their height. Pure.
import {
  buildGroundTile,
  surfaceHeightAt,
  type PreparedSurface,
  type SurfaceGeometry,
} from './surface-arrays';

/** Roofs that begin higher than this over the ground are out of reach for everybody, m. */
const HIGHEST_FOOT_M = 6;
const LOWEST_M = 0.5;
/** Steeper faces are walls (cosine of the slope). */
const WALL_COS = 0.35;
/** What stands on and hangs on houses, but is no roof. */
const NO_ROOF =
  /^(balcony|bridge|car_|foundation|block_plinth|facade_trim|window|door|siding|gas_|ac_|metal_antenna|chimney|awning_|fence|wire|pole|lamp|traffic|sign|hero)/;

export function lowRoofs(
  parts: readonly (SurfaceGeometry & { material: string; indices: ArrayLike<number> })[],
  groundAt: (x: number, z: number) => number,
): PreparedSurface | null {
  const found: SurfaceGeometry[] = [];
  for (const { material, positions: p, indices } of parts) {
    if (NO_ROOF.test(material)) continue;
    const kept: number[] = [];
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const a = indices[i]! * 3;
      const b = indices[i + 1]! * 3;
      const c = indices[i + 2]! * 3;
      const ux = p[b]! - p[a]!;
      const uy = p[b + 1]! - p[a + 1]!;
      const uz = p[b + 2]! - p[a + 2]!;
      const vx = p[c]! - p[a]!;
      const vy = p[c + 1]! - p[a + 1]!;
      const vz = p[c + 2]! - p[a + 2]!;
      const ny = Math.abs(uz * vx - ux * vz);
      if (ny < WALL_COS * Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx)) continue;
      const foot =
        Math.min(p[a + 1]!, p[b + 1]!, p[c + 1]!) -
        groundAt((p[a]! + p[b]! + p[c]!) / 3, (p[a + 2]! + p[b + 2]! + p[c + 2]!) / 3);
      if (foot > LOWEST_M && foot < HIGHEST_FOOT_M)
        kept.push(indices[i]!, indices[i + 1]!, indices[i + 2]!);
    }
    if (kept.length) found.push({ positions: p, indices: kept });
  }
  return buildGroundTile(found);
}

export interface LowRoofs {
  set(tile: string, roofs: PreparedSurface | null): void;
  /** The highest roof over (x, z) that is not above `limit`; null = none. */
  topAt(x: number, z: number, limit?: number): number | null;
}

export function createLowRoofs(): LowRoofs {
  const tiles = new Map<string, PreparedSurface>();
  return {
    set(id, roofs) {
      if (roofs) tiles.set(id, roofs);
      else tiles.delete(id);
    },
    topAt(x, z, limit) {
      let best: number | null = null;
      for (const tile of tiles.values()) {
        const y = surfaceHeightAt(tile, x, z, undefined, limit);
        if (y !== null && (best === null || y > best)) best = y;
      }
      return best;
    },
  };
}
