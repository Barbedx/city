// What the potholes of the asphalt do to the driven car: every wheel that drops into one throws the
// body up, the harder the deeper the hole and the faster the car. Pure.
import { WHEEL_INSET_M, wheelContactPoints } from './car-ground';
import { DEEPEST_HOLE_M, type RoadHoles } from './potholes';

/** A slower car rolls through a hole without a blow; from the second speed on it is the hardest, m/s. */
const SOFT_MPS = 2;
const HARD_MPS = 18;
const TRACK_M = 1.5;
/** Upward speed of the body after the hardest blow, m/s. */
const THROW_MPS = 1.5;
/** The springs bring the body back: 1/s² and 1/s, as in car-motion. */
const SPRING = 78;
const DAMPING = 7.2;

/** 0…1 */
export const holeBlow = (depth: number, speed: number): number =>
  (Math.min(depth / DEEPEST_HOLE_M, 1) * Math.min(Math.max(speed - SOFT_MPS, 0), HARD_MPS)) /
  HARD_MPS;

export function createHoleRide(holes: RoadHoles) {
  const inside = [false, false, false, false];
  let rate = 0;
  return {
    /** The body over its usual height, m. */
    lift: 0,
    reset() {
      inside.fill(false);
      rate = this.lift = 0;
    },
    /** One substep of the wheels; returns the hardest new blow, 0…1. */
    step(x: number, z: number, yaw: number, base: number, speed: number): number {
      let hardest = 0;
      const inset = 2 * WHEEL_INSET_M;
      wheelContactPoints(x, z, yaw, base + inset, TRACK_M + inset).forEach((wheel, i) => {
        const depth = holes.depthAt(wheel.x, wheel.z);
        if (depth > 0 && !inside[i]) hardest = Math.max(hardest, holeBlow(depth, speed));
        inside[i] = depth > 0;
      });
      rate += THROW_MPS * hardest;
      return hardest;
    },
    settle(dt: number) {
      rate -= (this.lift * SPRING + rate * DAMPING) * dt;
      this.lift += rate * dt;
    },
  };
}
