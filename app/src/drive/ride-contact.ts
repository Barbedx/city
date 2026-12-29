import type { CityCollision } from './city-collision';
import { SIDECAR_M, FRONT_M } from './ride-fit';
import { RIDE_SPECS, type RideState } from './ride-motion';
import { isMotor, type RideKind } from './ride-spots';

// At 30 Hz a fast motorcycle can move almost a metre between ticks. Sweep both axles
// and the sidecar in short steps. On first contact stop the sweep, not the simulation.
const SAMPLE_M = 0.34;
export function rideContact(
  city: CityCollision,
  kind: RideKind,
  before: Pick<RideState, 'x' | 'z' | 'yaw'>,
  state: RideState,
  y: number,
) {
  const dx = state.x - before.x,
    dz = state.z - before.z;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / SAMPLE_M));
  const motor = isMotor(kind);
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      x = before.x + t * dx,
      z = before.z + t * dz,
      yaw = before.yaw + t * (state.yaw - before.yaw);
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    function probe(f: number, right: number, r: number) {
      const a = x - sin * f + cos * right,
        b = z - cos * f - sin * right;
      const wall = city.collideCircle(a, b, r);
      const p = wall.hit ? wall : city.collideVehicles(a, y, b, r);
      return p.hit ? { x: x + p.x - a, z: z + p.z - b, pushX: p.x - a, pushZ: p.z - b } : null;
    }
    const front = FRONT_M[kind];
    const hit =
      probe(0, 0, 0.415) ??
      (motor
        ? (probe(front - 0.13, 0, 0.32) ?? probe(front - RIDE_SPECS[kind].wheelbase, 0, 0.31))
        : null) ??
      (kind === 'ural' ? (probe(0.3, SIDECAR_M, 0.48) ?? probe(-0.4, SIDECAR_M, 0.53)) : null);
    if (hit) return hit;
  }
  return { x: state.x, z: state.z, pushX: 0, pushZ: 0 };
}
