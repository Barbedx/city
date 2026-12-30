import { indexSettlements } from '../../src/app/corridor-places';
import { corridorPlaces } from '../../src/app/corridor-navigation';
import type { TerrainGrid } from '../../src/drive/terrain-grid';
import { WallColumns } from '../../../tools/world-builder/map/quality/buildings';
import type { TileAudit } from '../../../tools/world-builder/map/quality/audit';
import type { Mesh } from '../../../tools/world-builder/map/quality/surface';

// survey/navigation.py assigns 250 m to hamlets and 550 m to villages.
const VILLAGE_RADIUS_M = 550;
export const surveyVillage = indexSettlements(
  corridorPlaces.filter(p => p.radius <= VILLAGE_RADIUS_M),
).nearest;

// A whole house is exported in its centre tile. A corner in the next tile
// still rests on the same triangular region grid (not a bilinear patch).
function groundAt(g: TerrainGrid, x: number, z: number) {
  const u = (x - g.x0) / g.cell,
    v = (z - g.z0) / g.cell;
  if (u < 0 || v < 0 || u > g.n || v > g.n) return null;
  const i = Math.min(Math.floor(u), g.n - 1),
    j = Math.min(Math.floor(v), g.n - 1);
  const a = u - i,
    b = v - j,
    row = g.heights[j]!,
    next = g.heights[j + 1]!;
  return (
    row[i]! * (1 - Math.max(a, b)) +
    next[i + 1]! * Math.min(a, b) +
    (a > b ? row[i + 1]! * (a - b) : next[i]! * (b - a))
  );
}

type Place = { kind: string; name: string; x: number; z: number };
export function regionVillages(places: Place[], grid: TerrainGrid) {
  const village = indexSettlements(
    places.filter(p => p.kind === 'village').map(p => ({ ...p, radius: VILLAGE_RADIUS_M })),
  ).nearest;
  return (tile: TileAudit, parts: (Mesh & { material: string })[]) => {
    const walls = new WallColumns();
    for (const part of parts) {
      if (/^region_wall_|^facade_|^(brick_red|brick_silicate|wood_planks)__/.test(part.material))
        walls.add(part);
      if (part.material === 'concrete_raw__a39e92') walls.add(part, true);
    }
    walls.check(tile, (x, z) => tile.terrain.height(x, z) ?? groundAt(grid, x, z), village);
  };
}
