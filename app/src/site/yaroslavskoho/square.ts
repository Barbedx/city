import { poly } from '../../../../world/map/sources/no-infill/torhova-square.json';
import { bounds, insidePolygon } from '../../build/polygon';

// Match the paved outline, not the nearest road: the through lane keeps its street name.
const outline = poly.map(([x, z]): [number, number] => [x!, z!]);
const { minX, minZ, maxX, maxZ } = bounds(outline);

export function onTorhovaSquare(x: number, z: number): boolean {
  return x >= minX && x <= maxX && z >= minZ && z <= maxZ && insidePolygon([x, z], outline);
}

export function squareName(x: number, z: number): string | null {
  return onTorhovaSquare(x, z) ? 'Торгова площа' : null;
}
