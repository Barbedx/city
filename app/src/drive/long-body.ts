// Sweep the same five sections of a long vehicle when fitting its route and when
// driving it. The outer sections include the overhang beyond the front and rear axles.
import type { CityCollision } from './city-collision';

const SECTIONS_PER_HALF = 2;

export function bodyContact(
  map: Pick<CityCollision, 'collideCar'>,
  x: number,
  z: number,
  yaw: number,
  endOffset: number,
  radius: number,
) {
  const dx = (Math.sin(yaw) * endOffset) / SECTIONS_PER_HALF;
  const dz = (Math.cos(yaw) * endOffset) / SECTIONS_PER_HALF;
  for (let i = -SECTIONS_PER_HALF; i <= SECTIONS_PER_HALF; i++) {
    const px = x + i * dx,
      pz = z + i * dz;
    const touch = map.collideCar(px, pz, radius, false);
    if (touch.hit) return { dx: touch.x - px, dz: touch.z - pz };
  }
  return null;
}
