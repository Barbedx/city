// A short sweep of the bumper, not an unbounded ray along the road tangent (which
// would brake for somebody's garden on the outside of every bend).
import type { GroundBox } from '../drive/city-collision';
import { RIBBON_STEP_M } from './traffic-ribbon';
import type { TrafficCar } from './traffic-car';

export type RoadFences = (
  x: number,
  z: number,
  radius: number,
  visit: (box: GroundBox) => void,
) => void;
const LOOK_M = 8;
// Leave space for the outside front corner to swing through a U-turn.
const GAP_M = 2.25;

export function createFenceScanner(fences: RoadFences) {
  let x = 0,
    z = 0,
    hx = 0,
    hz = 0,
    width = 0,
    nearest = 0;
  // Clip the moving bumper against the two fence axes and the car's own axes.
  // The span of the bumper along an axis expands the interval on that axis.
  const visit = (b: GroundBox) => {
    const dx = b.cx - x,
      dz = b.cz - z;
    const u = hx * b.ux + hz * b.uz,
      v = hx * b.vx + hz * b.vz;
    const side = hz * dx - hx * dz;
    if (Math.abs(side) > width + Math.abs(v) * b.hu + Math.abs(u) * b.hv) return;
    const along = dx * hx + dz * hz,
      reach = Math.abs(u) * b.hu + Math.abs(v) * b.hv;
    let enter = along - reach,
      exit = along + reach;
    if (exit < 0 || enter >= nearest) return;
    const cu = dx * b.ux + dz * b.uz,
      cv = dx * b.vx + dz * b.vz;
    const hu = b.hu + width * Math.abs(v),
      hv = b.hv + width * Math.abs(u);
    if (Math.abs(u) < 1e-7) {
      if (Math.abs(cu) > hu) return;
    } else {
      enter = Math.max(enter, cu / u - hu / Math.abs(u));
      exit = Math.min(exit, cu / u + hu / Math.abs(u));
    }
    if (Math.abs(v) < 1e-7) {
      if (Math.abs(cv) > hv) return;
    } else {
      enter = Math.max(enter, cv / v - hv / Math.abs(v));
      exit = Math.min(exit, cv / v + hv / Math.abs(v));
    }
    if (exit >= Math.max(0, enter)) nearest = Math.min(nearest, enter);
  };
  return (car: TrafficCar) => {
    hx = -Math.sin(car.yaw);
    hz = -Math.cos(car.yaw);
    width = car.width / 2;
    x = car.x + (hx * car.length) / 2;
    z = car.z + (hz * car.length) / 2;
    nearest = Infinity;
    const half = Math.min(LOOK_M, GAP_M + 1 + car.currentSpeed * 0.8) / 2;
    fences(x + half * hx, z + half * hz, Math.hypot(half, width), visit);
    if (nearest > 2 * half) return Infinity;
    const k = Math.floor(car.travel / RIBBON_STEP_M);
    const onBend = car.ribbon.edge(k) < 0 || car.ribbon.edge(k + 1) < 0;
    return Math.max(0, nearest - (onBend ? 0.35 : GAP_M));
  };
}
