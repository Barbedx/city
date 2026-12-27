import { toCar, type CarPoint, type CarPose } from './car-entry';

/** Vehicle-local +X is the right side. On the front/rear centreline the driver takes priority. */
export const boardsAsPassenger = (car: CarPose, player: CarPoint): boolean =>
  toCar(car, player).x > 0.08;

export function closestVehicle<T extends { dist: number }>(...targets: (T | null)[]): T | null {
  return targets.reduce<T | null>(
    (best, next) => (next && (!best || next.dist < best.dist) ? next : best),
    null,
  );
}
