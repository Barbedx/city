import type { BusStop } from '../bus/types';

/** Clip the camera-to-car segment against the footprint of the village shelter
 * in bus-stop-mesh.ts. A small margin keeps the camera clear of its sheet walls. */
export function shelterInView(
  stop: Pick<BusStop, 'x' | 'z' | 'yaw'>,
  car: { x: number; z: number },
  eye: { x: number; z: number },
): boolean {
  const c = Math.cos(stop.yaw),
    s = Math.sin(stop.yaw);
  const x = car.x - stop.x,
    z = car.z - stop.z;
  const dx = eye.x - car.x,
    dz = eye.z - car.z;
  const localX = x * c - z * s - 1.9,
    localZ = x * s + z * c - 3.2;
  const stepX = dx * c - dz * s,
    stepZ = dx * s + dz * c;
  // Test both axes of the shelter and the normal to the sightline.
  const halfX = 1.1,
    halfZ = 2.05;
  if (
    Math.abs(localX + stepX / 2) > halfX + Math.abs(stepX) / 2 ||
    Math.abs(localZ + stepZ / 2) > halfZ + Math.abs(stepZ) / 2
  )
    return false;
  return (
    Math.abs(stepX * localZ - stepZ * localX) <= halfX * Math.abs(stepZ) + halfZ * Math.abs(stepX)
  );
}
