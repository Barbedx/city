// Where a car can be hailed: the middle of every named street block, with a place to wait on the
// pavement. Built once from the streets of the town. Pure.
import {
  collectCarriageways,
  SIDEWALK_SETBACK_M,
  type PedestrianSurface,
} from '../render/pedestrian-surface';
import type { Stop } from '../game/orders';

/** Shorter pieces of road are corners and junctions, m. */
const MIN_BLOCK_M = 25;
/** One stop in every square of this side, m. */
const APART_M = 110;
/** A landmark this near names the stop, m. */
const LANDMARK_M = 70;
/** The car stops in its lane, this far from the kerb, m. */
const KERB_M = 1.6;

export interface StopWorld {
  /** The street at a place; null where it has no name. */
  street(x: number, z: number): string | null;
  /** Somebody can stand there. */
  free(x: number, z: number): boolean;
  landmarks: readonly { name: string; x: number; z: number }[];
}

export function orderStops(
  { roads }: Pick<PedestrianSurface, 'roads'>,
  { street, free, landmarks }: StopWorld,
): Stop[] {
  const taken = new Set<string>();
  const stops: Stop[] = [];
  for (const { ax, az, bx, bz, halfWidth } of collectCarriageways({ roads } as PedestrianSurface)) {
    const length = Math.hypot(bx - ax, bz - az);
    if (length < MIN_BLOCK_M) continue;
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    const square = `${Math.floor(x / APART_M)},${Math.floor(z / APART_M)}`;
    if (taken.has(square)) continue;
    const name =
      landmarks.find(place => Math.hypot(place.x - x, place.z - z) < LANDMARK_M)?.name ??
      street(x, z);
    if (!name) continue;
    // Either pavement will do.
    for (const side of [1, -1]) {
      const nx = (-(bz - az) / length) * side;
      const nz = ((bx - ax) / length) * side;
      const off = halfWidth + SIDEWALK_SETBACK_M;
      const waitX = x + nx * off;
      const waitZ = z + nz * off;
      if (!free(waitX, waitZ)) continue;
      const lane = Math.max(0, halfWidth - KERB_M);
      stops.push({ name, x: x + nx * lane, z: z + nz * lane, waitX, waitZ });
      taken.add(square);
      break;
    }
  }
  return stops;
}
