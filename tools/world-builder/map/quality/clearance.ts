import type { TileAudit } from './audit';
import type { Mesh } from './surface';

// A bridge can pass above an obstacle. Require a vertical overlap with the vehicle,
// and probe inside the carriageway to exclude roadside furniture and kerbs.
const CAR_HEIGHT_M = 1.8;
const INSET_M = 1;
export function obstacle(
  tile: TileAudit,
  kind: string,
  x: number,
  z: number,
  low: number,
  high: number,
) {
  const y = tile.paved.height(x, z);
  if (y === null || low > y + CAR_HEIGHT_M || high < y) return;
  const inside = [
    [INSET_M, 0],
    [-INSET_M, 0],
    [0, INSET_M],
    [0, -INSET_M],
  ].every(([dx, dz]) => tile.paved.height(x + dx!, z + dz!) !== null);
  tile.flag(`${kind}_ON_ROAD`, x, z, low, y, inside);
}

// Inspect the vertical sides, not the centre of a canopy or overhanging roof.
export function walls(
  tile: TileAudit,
  kind: string,
  { positions: p, indices }: Mesh,
  x0 = 0,
  z0 = 0,
) {
  const count = indices?.length ?? p.length / 3;
  for (let i = 0; i < count; i += 3) {
    const a = (indices?.[i] ?? i) * 3,
      b = (indices?.[i + 1] ?? i + 1) * 3,
      c = (indices?.[i + 2] ?? i + 2) * 3;
    const high = Math.max(p[a + 1]!, p[b + 1]!, p[c + 1]!),
      low = Math.min(p[a + 1]!, p[b + 1]!, p[c + 1]!);
    if (high - low < 0.5) continue;
    const x = x0 + (p[a]! + p[b]! + p[c]!) / 3,
      z = z0 + (p[a + 2]! + p[b + 2]! + p[c + 2]!) / 3;
    obstacle(tile, kind, x, z, low, high);
  }
}
