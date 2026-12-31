import type { TileAudit } from './audit';
import type { Mesh } from './surface';

// Cut triangles at the survey seam can split a single upright into several edges.
// Do not count roof-only positions, including the sloping roof after seam blending.
type Column = { x: number; z: number; low: number; high: number };
type Height = (x: number, z: number) => number | null;
const GAP_M = 0.1;
const MIN_EXPOSED_M = 1;

export class WallColumns {
  constructor(private readonly ruinWall?: (x: number, z: number) => boolean) {}

  private columns = new Map<string, Column>();
  private feet = new Map<string, Column>();

  add({ positions: p, indices }: Mesh, footing = false) {
    const columns = footing ? this.feet : this.columns;
    const count = indices?.length ?? p.length / 3;
    if (count % 3) throw Error('Incomplete wall face');
    for (let i = 0; i < count; i += 3) {
      for (let j = 0; j < 3; j++) {
        const u = i + j,
          v = i + ((j + 1) % 3);
        const a = (indices?.[u] ?? u) * 3,
          b = (indices?.[v] ?? v) * 3;
        const x = p[a]!,
          z = p[a + 2]!,
          y = p[a + 1]!,
          top = p[b + 1]!;
        if (x !== p[b] || z !== p[b + 2] || y === top) continue;
        if (!Number.isFinite(x + z + y + top)) throw Error('Invalid building vertex');
        const key = `${x}:${z}`;
        const prev = columns.get(key);
        columns.set(key, {
          x,
          z,
          low: Math.min(y, top, prev?.low ?? Infinity),
          high: Math.max(y, top, prev?.high ?? -Infinity),
        });
      }
    }
  }

  check(
    tile: TileAudit,
    height: Height,
    village: (x: number, z: number) => string | null,
    x0 = 0,
    z0 = 0,
  ) {
    const { pack, report } = tile;
    for (const [key, wall] of this.columns) {
      const x = wall.x + x0,
        z = wall.z + z0;
      const foot = this.feet.get(key);
      const low = foot && foot.high >= wall.low - GAP_M ? Math.min(foot.low, wall.low) : wall.low;
      const y = height(x, z);
      const name = village(x, z);
      report.count(`${pack}:wallColumns`);
      if (name) {
        report.count(`${pack}:villageColumns`);
        report.count(`${pack}:village:${name}`);
      }
      if (y === null || !Number.isFinite(y)) tile.flag('BUILDING_NO_GROUND', x, z, low, null);
      else if (low > y + GAP_M) tile.flag('FLOATING_BUILDING', x, z, low, y);
      else if (wall.high < y + MIN_EXPOSED_M) {
        if (wall.high > y && this.ruinWall?.(x, z)) report.count(`${pack}:lowRuinColumns`);
        else tile.flag('BURIED_BUILDING', x, z, wall.high, y);
      }
    }
  }
}
