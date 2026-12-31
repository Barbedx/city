// Yaroslavskoho 15, OSM 1489714570. Use the actual shop end, not an independent
// billboard: the street corner moved back when the pavement was cleared.
import type { SourcePart, TileSource } from '../../render/city/page-source';
import { flatSides, type Side } from '../../render/city/wall-coordinates';

const CORNER_X = 537.7;
const CORNER_Z = 886.0;
const EDGE_M = 0.15;
const WIDTH_M = 6.2;
const PAINT_OFFSET_M = 0.025;
const IMAGE = '/assets/things/yaroslavskoho-15.webp';

function streetCorner({ positions: p }: SourcePart, side: Side) {
  const x = p[3 * side.start]!,
    z = p[3 * side.start + 2]!;
  const delta = side.left - x * side.tx - z * side.tz;
  return { x: x + delta * side.tx, z: z + delta * side.tz };
}

function isShopEnd(part: SourcePart, side: Side): boolean {
  if (side.right - side.left < 10 || side.high - side.low < 5 || side.tz > -0.9) return false;
  const { x, z } = streetCorner(part, side);
  return Math.hypot(x - CORNER_X, z - CORNER_Z) < 1.8;
}

export function paintYaroslavskoho({ parts, looks }: TileSource): void {
  for (const part of parts) {
    if (part.material !== 'kit_atlas') continue;
    const { sides, of } = flatSides(part);
    const wall = sides.find(s => isShopEnd(part, s));
    if (!wall) continue;
    const { x, z } = streetCorner(part, wall);
    const { tx, tz, high } = wall;
    // Keep a doorway to the right of the mural. Remove only complete display
    // quads which would cover either the painting or the relocated door.
    const hidden = new Set<number>();
    const doorRight = WIDTH_M + 1.65;
    const p = part.positions;
    for (const [id, s] of sides.entries()) {
      if (s === wall || s.right - s.left > 3 || s.tz > -0.9) continue;
      const a = streetCorner(part, s);
      const dx = a.x - x,
        dz = a.z - z;
      if (Math.abs(dx * tz - dz * tx) > EDGE_M) continue;
      const centre = dx * tx + dz * tz + (s.right - s.left) / 2;
      if (centre < 0 || centre > doorRight) continue;
      if (s.high - s.low > 2 && s.right - s.left < 1.5) {
        const shift = WIDTH_M + 0.96 - centre;
        for (let i = 0; i < of.length; i++)
          if (of[i] === id) {
            p[i * 3] = p[i * 3]! + tx * shift;
            p[i * 3 + 2] = p[i * 3 + 2]! + tz * shift;
          }
      } else hidden.add(id);
    }
    if (hidden.size) part.indices = part.indices.filter(v => !hidden.has(of[v]!));
    const corner = (right: number, y: number) => [
      x + tx * right - tz * PAINT_OFFSET_M,
      y,
      z + tz * right + tx * PAINT_OFFSET_M,
    ];
    const bottom = high - WIDTH_M;
    const name = 'yaroslavskoho_mural';
    parts.push({
      node: name,
      material: name,
      look: looks.length,
      positions: Float32Array.from([
        ...corner(0, bottom),
        ...corner(WIDTH_M, bottom),
        ...corner(WIDTH_M, high),
        ...corner(0, high),
      ]),
      normals: Float32Array.from(Array(4).fill([-tz, 0, tx]).flat()),
      indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
      ambient: null,
      uv: Float32Array.of(0, 1, 1, 1, 1, 0, 0, 0),
    });
    looks.push({
      name,
      image: IMAGE,
      colour: [1, 1, 1, 1],
      glow: [0, 0, 0],
      metal: 0,
      rough: 0.92,
    });
    return;
  }
}
