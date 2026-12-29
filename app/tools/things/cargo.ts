// Small unloading bays along the walls of factories and behind shops. The packed grounds file
// calls both farms and industry 'farmyard', so keep the distinction from the original extract.
import { chance, depthInPolygon, insidePolygon } from '../../src/render/city/ground-map/plan-math';
import { outlineOf, type OsmElement } from '../landmarks/footprint';
import type { HouseRow } from './places';
import { SOFT, yawTowards, type Site } from './site';

export type Land = OsmElement & { tags?: { landuse?: string } };
interface Drive {
  buildings: HouseRow[];
  cars: number[][];
}
interface Wall {
  x: number;
  z: number;
  nx: number;
  nz: number;
  length: number;
}

// Metres along the wall and out into the yard, then radians relative to the face of the wall.
// Leave the handles out, forks towards the wall. Use narrower deliveries at shops.
const WORKS = [
  [
    ['ibc', -1.92, 1.42, 0],
    ['ibc', -0.68, 1.42, 0],
    ['cargo', 0.56, 1.31, 0],
    ['pallet-jack', 1.76, 1.63, -0.22],
  ],
  [
    ['pallet', -1.85, 1.23, 0.08],
    ['cargo', -0.57, 1.27, 0],
    ['cargo', 0.53, 1.26, 0],
    ['ibc', 1.81, 1.46, 0],
  ],
  [
    ['cargo', -1.88, 1.24, 0],
    ['pallet-jack', -0.74, 1.68, 0.14],
    ['pallet', 0.53, 1.28, 0],
    ['ibc', 1.91, 1.4, 0],
  ],
] as const;
const SHOP = [
  [
    ['cargo', -1.12, 1.2, 0],
    ['crate', -0.06, 1.02, 0],
    ['crate', 0.04, 1.62, -0.16],
    ['pallet-jack', 1.11, 1.64, 0.19],
  ],
  [
    ['pallet', -1.08, 1.19, 0.08],
    ['cargo', 0.21, 1.24, 0],
    ['crate', 1.28, 1.12, 0.24],
  ],
  [
    ['cargo', -1.04, 1.24, 0],
    ['cargo', 0.06, 1.24, 0],
    ['crate', 1.11, 1.04, 0],
    ['crate', 1.19, 1.7, 0.16],
  ],
] as const;
const GAP_M = 0.1;
const SLOPE_M = 0.085;
const SPACING_M = 35;
const WINDOW_OFFSET_M = 0.85;
const MAX_SHOP_HEIGHT_M = 11;

// Corners can wind either way. The normal points away from the centre of the building.
function wall(row: HouseRow, side: number): Wall {
  const i = side * 2,
    j = (i + 2) % 8;
  const x = (row[i]! + row[j]!) / 2,
    z = (row[i + 1]! + row[j + 1]!) / 2;
  const dx = row[j]! - row[i]!,
    dz = row[j + 1]! - row[i + 1]!;
  const length = Math.hypot(dx, dz);
  const sign = (2 * x - row[0]! - row[4]!) * dz - (2 * z - row[1]! - row[5]!) * dx > 0 ? 1 : -1;
  return { x, z, nx: (sign * dz) / length, nz: (-sign * dx) / length, length };
}

function shopFront(site: Site, { x, z, nx, nz, length }: Wall): boolean {
  return site.town.windows.some(w => {
    const u = w.x - x,
      v = w.z - z;
    return (
      w.tx * nz - w.tz * nx > 0.99 &&
      Math.abs(u * nx + v * nz) < WINDOW_OFFSET_M &&
      Math.abs(v * nx - u * nz) < length / 2
    );
  });
}

export function furnishCargo(site: Site, drive: Drive, lands: Land[]) {
  const zones = lands.filter(e => e.tags?.landuse === 'industrial').map(e => outlineOf(e).flat());

  drive.buildings.forEach((row, id) => {
    const cx = (row[0]! + row[4]!) / 2,
      cz = (row[1]! + row[5]!) / 2;
    const zone = zones.find(points => insidePolygon(points, cx, cz));
    if (!zone && row[9]! - row[8]! > MAX_SHOP_HEIGHT_M) return;
    const walls = [0, 1, 2, 3].map(i => wall(row, i));
    if (Math.min(walls[0]!.length, walls[1]!.length) < 6) return;
    const layouts = zone ? WORKS : SHOP;
    const layout = layouts[Math.floor(chance(id, 17) * layouts.length)]!;
    const half = zone ? 2.65 : 1.9;
    for (const [side, face] of walls.entries()) {
      if (face.length < (zone ? 18 : 10)) continue;
      if (!zone && !shopFront(site, walls[(side + 2) % 4]!)) continue;
      if (shopFront(site, face)) continue;
      const { nx, nz } = face,
        yaw = yawTowards(nx, nz);
      // Avoid both the centre (loading doors) and the ends of the wall.
      for (const fraction of [0.26, -0.26, 0.18, -0.18]) {
        const offset =
          Math.sign(fraction) *
          Math.min(face.length * Math.abs(fraction), face.length / 2 - half - 0.9);
        const x = face.x - nz * offset,
          z = face.z + nx * offset;
        if (zone && depthInPolygon(zone, x, z) < 4) continue;
        if (site.isNear(/^cargo$/, x, z, SPACING_M)) continue;
        // The drive box may extend beyond the actual wall of a stepped building.
        if (![-1, 0, 1].every(d => site.town.isTaken(x - nz * d, z + nx * d))) continue;
        if (
          drive.cars.some(
            ([a, b, , , length]) => Math.hypot(a! - x, b! - z) < half + length! / 2 + 2,
          )
        )
          continue;
        // Reserve an open approach in front, not a narrow gap against a fence or another building.
        let clear = true;
        for (let d = 3; d <= 6; d += 0.5)
          for (const u of [-1.5, 0, 1.5])
            if (site.town.isTaken(x + nx * d - nz * u, z + nz * d + nx * u)) clear = false;
        if (!clear || site.isNear(/./, x + nx * 4.5, z + nz * 4.5, 2.1)) continue;
        const items = layout.map(([name, u, v, turn]) => ({
          name,
          x: x - nz * u + nx * v,
          z: z + nx * u + nz * v,
          yaw: yaw + turn,
        }));
        if (!site.putGroup(items, SOFT, GAP_M, SLOPE_M)) continue;

        return;
      }
    }
  });
}
