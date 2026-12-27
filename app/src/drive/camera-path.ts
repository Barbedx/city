// Sweep the line between a subject and the lens. Scene geometry lives in metres.
import type { TreesInBox, TreeRow } from '../destruction/tree-trunks';
import { OLD_HEIGHT_M } from '../render/forest/species';
import type { FenceThing, ThingSource } from './fences';

const NEAR_PLANE_M = 0.36;
const KEEP_TREES_M = 8;
const TREE_PAD_M = 2.25;
/** Low foliage reaches across the road even on the shorter trees. */
const LOW_CROWN_M = 1.42;
const TRUNK_CLEARANCE_M = 0.8;
const BRANCH_CLEARANCE_M = 0.5;
const FULL_COVER_M = 0.45;
/** Reload even at rest: the forest streams in after the first driving frame. */
const REFRESH_MS = 600;
const PARALLEL = 1e-6;

/** Horizontal unit direction dx, dz. Returns the safe distance along it in metres. */
export type CameraPath = (
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  length: number,
  eyeY: number,
) => number;

export function createCameraPath(treesInBox: TreesInBox, things: ThingSource): CameraPath {
  let trees: readonly TreeRow[] = [];
  let centreX = NaN,
    centreZ = NaN,
    held = 0,
    refreshAt = 0;
  let x = 0,
    y = 0,
    z = 0,
    dx = 0,
    dz = 0,
    rise = 0,
    free = 0;
  let enter = 0,
    leave = 0;

  // Intersect a segment with the three slabs of the oriented prop box.
  function crosses(origin: number, step: number, half: number): boolean {
    if (Math.abs(step) < PARALLEL) return Math.abs(origin) < half;
    const middle = -origin / step;
    const reach = half / Math.abs(step);
    enter = Math.max(enter, middle - reach);
    leave = Math.min(leave, middle + reach);
    return enter <= leave;
  }
  function consider({ box, minY, maxY }: FenceThing): void {
    if (
      maxY < y + Math.min(0, free * rise) - NEAR_PLANE_M ||
      minY > y + Math.max(0, free * rise) + NEAR_PLANE_M
    )
      return;
    const ax = x - box.cx,
      az = z - box.cz;
    enter = 0;
    leave = free;
    if (!crosses(ax * box.ux + az * box.uz, dx * box.ux + dz * box.uz, box.hu + NEAR_PLANE_M))
      return;
    if (!crosses(ax * box.vx + az * box.vz, dx * box.vx + dz * box.vz, box.hv + NEAR_PLANE_M))
      return;
    if (!crosses(y - (maxY + minY) / 2, rise, (maxY - minY) / 2 + NEAR_PLANE_M)) return;
    free = enter;
  }

  return (fromX, fromY, fromZ, dirX, dirZ, length, eyeY) => {
    if (length <= 0) return 0;
    x = fromX;
    y = fromY;
    z = fromZ;
    dx = dirX;
    dz = dirZ;
    rise = (eyeY - y) / length;
    free = length;
    const now = performance.now();
    const reach = length + TREE_PAD_M;
    if (
      now >= refreshAt ||
      Math.abs(x - centreX) + reach > held ||
      Math.abs(z - centreZ) + reach > held
    ) {
      held = reach + KEEP_TREES_M;
      trees = treesInBox(x - held, z - held, x + held, z + held);
      centreX = x;
      centreZ = z;
      refreshAt = now + REFRESH_MS;
    }
    for (let i = 0; i < trees.length; i++) {
      const row = trees[i]!;
      const ax = row[0] - x,
        az = row[2] - z;
      const along = ax * dx + az * dz;
      if (along <= 0 || along > length + TREE_PAD_M) continue;
      // Leave space for branches around the trunk, including when the lens is inside a crown.
      const side = Math.abs(ax * dz - az * dx);
      if (side >= TREE_PAD_M) continue;
      const at = y + Math.min(along, length) * rise;
      const top = row[1] + (OLD_HEIGHT_M[row[4] ?? 1] ?? OLD_HEIGHT_M[1]!) * row[3];
      if (at > top + NEAR_PLANE_M || at < row[1] - NEAR_PLANE_M) continue;
      // Close in before the trunk crosses the centre of the frame. A hard cylinder
      // intersection jumps as soon as the orbit reaches its tangent.
      const band = Math.min(TREE_PAD_M, Math.sqrt(ax * ax + az * az));
      const core = Math.min(FULL_COVER_M, band / 2);
      const t = Math.min(1, (band - side) / (band - core));
      const radius = Math.max(
        LOW_CROWN_M,
        Math.min(TREE_PAD_M, TRUNK_CLEARANCE_M + row[3] * BRANCH_CLEARANCE_M),
      );
      const inside = Math.max(0, along - radius);
      free = Math.min(free, length - (length - inside) * t * t * (3 - 2 * t));
    }
    const half = free / 2;
    things(x + dx * half, z + dz * half, half + NEAR_PLANE_M, consider);
    return free;
  };
}
