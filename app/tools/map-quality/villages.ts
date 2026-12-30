import { indexSettlements } from '../../src/app/corridor-places';
import { corridorPlaces } from '../../src/app/corridor-navigation';
import type { TerrainGrid } from '../../src/drive/terrain-grid';
import { WallColumns } from '../../../tools/world-builder/map/quality/buildings';
import type { Audit, TileAudit } from '../../../tools/world-builder/map/quality/audit';
import type { Mesh } from '../../../tools/world-builder/map/quality/surface';

// survey/navigation.py assigns 250 m to hamlets and 550 m to villages.
const VILLAGE_RADIUS_M = 550;
const villages = corridorPlaces.filter(p => p.radius <= VILLAGE_RADIUS_M);
// A name alone can refer to both a village and a distinct nearby hamlet.
const surveyPlaces = villages.map(p =>
  villages.some(other => other.name === p.name && other.id !== p.id)
    ? { ...p, name: `${p.name} (${p.x}, ${p.z})` }
    : p,
);
export const surveyVillage = indexSettlements(surveyPlaces).nearest;

// A corridor may cover just a road near a village. Only report an empty sample
// where the actual centre is on decoded ground, not just inside the tile bounds.
export function recordVillageCentres(
  tile: TileAudit,
  x0: number,
  z0: number,
  height: (x: number, z: number) => number | null,
) {
  for (const { name, x, z } of surveyPlaces) {
    if (x < x0 || x >= x0 + 1000 || z < z0 || z >= z0 + 1000) continue;
    if (height(x, z) !== null) tile.report.counts[`${tile.pack}:village:${name}`] ??= 0;
  }
}

export function villageSummary(audit: Audit, pack: string) {
  const prefix = `${pack}:village:`;
  const names = Object.keys(audit.counts).filter(k => k.startsWith(prefix));
  const empty = names.filter(k => !audit.counts[k]).map(k => k.slice(prefix.length));
  const columns = audit.counts[`${pack}:villageColumns`] ?? 0;
  if (!columns) throw Error(`No village walls checked in ${pack}`);
  return { columns, namesWithWalls: names.length - empty.length, empty };
}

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
type RegionSources = {
  villageRadii?: Record<string, number>;
  ruinWings?: [number, number][][];
};

// The generated wings are rectangles. Match only their edges, with 1 cm for GLB rounding.
function ruinEdges(wings: [number, number][][]) {
  const edges = wings.flatMap(ring =>
    ring.map(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length]!;
      const dx = u - x,
        dz = v - z;
      return (a: number, b: number) => {
        const t = Math.max(0, Math.min(1, ((a - x) * dx + (b - z) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(a - x - t * dx, b - z - t * dz) < 0.01;
      };
    }),
  );
  return (x: number, z: number) => edges.some(edge => edge(x, z));
}

export function regionVillages(places: Place[], grid: TerrainGrid, sources: RegionSources = {}) {
  const ruinWall = ruinEdges(sources.ruinWings ?? []);
  const village = indexSettlements(
    places
      .filter(p => p.kind === 'village')
      .map(p => ({ ...p, radius: sources.villageRadii?.[p.name] ?? VILLAGE_RADIUS_M })),
  ).nearest;
  return (tile: TileAudit, parts: (Mesh & { material: string })[]) => {
    const walls = new WallColumns(ruinWall);
    for (const part of parts) {
      if (/^region_wall_|^facade_|^(brick_red|brick_silicate|wood_planks)__/.test(part.material))
        walls.add(part);
      if (part.material === 'concrete_raw__a39e92') walls.add(part, true);
    }
    walls.check(tile, (x, z) => tile.terrain.height(x, z) ?? groundAt(grid, x, z), village);
  };
}
