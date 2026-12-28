// A car that always waits by the road next to the place the game starts at.
import { boxFromPose, carHalfExtents } from '../drive/city-collision';
import { findSafeLandingSpot } from '../drive/city-places';
import type { CarKind } from '../traffic/car-model';
import type { Session } from './session';

/** Free space it looks for, m. */
const CLEAR_M = 3.2;

export interface SpawnCar {
  kind: CarKind;
  model: string;
  /** Its place from the driving spawn of the map, m east and south. */
  fromSpawn: { x: number; z: number };
  /** Its model has arrived; without it the car would be an empty mesh. */
  ready?(): boolean;
}

/** Parks it once the ground round the spot is loaded; call every frame. */
export function createSpawnCar(s: Session, { kind, model, fromSpawn, ready }: SpawnCar) {
  // There is only one, even after a graphics restart at the wheel.
  let parked = s.resume?.car?.model === model;
  return (): void => {
    const { fleet, collision, surface, surfaceIndex } = s;
    if (parked || !fleet || !collision || !surface || ready?.() === false) return;
    const { spawn } = surface;
    const near = { x: spawn.x + fromSpawn.x, z: spawn.z + fromSpawn.z };
    // Before the tile is there, the road height is unknown.
    if (surfaceIndex.heightAt(near.x, near.z) === null) return;
    const spot = findSafeLandingSpot(near.x, near.z, collision, CLEAR_M, spawn.yaw);
    const y = surfaceIndex.heightAt(spot.x, spot.z) ?? collision.walkHeight(spot.x, spot.z);
    parked = true;
    const mesh = fleet.createMesh(kind, 0, model);
    const car = fleet.park({ kind, paint: 0, model, mesh, x: spot.x, y, z: spot.z, yaw: spot.yaw });
    const { halfLength, halfWidth } = carHalfExtents(kind, model);
    collision.addRuntime(car.id, boxFromPose(car.x, car.z, car.yaw, halfLength, halfWidth));
    console.info(`${model} at ${car.x.toFixed(0)},${car.z.toFixed(0)}`);
  };
}
