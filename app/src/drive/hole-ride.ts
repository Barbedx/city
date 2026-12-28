// What the potholes of the asphalt do to the driven car: every wheel that drops into one throws the
// body up, the harder the deeper the hole and the faster the car. Pure.
import { WHEEL_INSET_M, wheelContactPoints } from './car-ground';
import { DEEPEST_HOLE_M, type RoadHoles } from './potholes';
import { dampingOf } from './suspension';

/** A slower car rolls through a hole without a blow; from the second speed on it is the hardest, m/s. */
const SOFT_MPS = 2;
const HARD_MPS = 18;
const TRACK_M = 1.5;
/** Upward speed of the body after the hardest blow, m/s. */
const THROW_MPS = 1.5;
/** The springs bring the body back: 1/s² and 1/s, as in car-motion. */
const SPRING = 78;
const DAMPING = 7.2;
/** Rolling speed of a body on worn springs after the hardest blow under one side, rad/s. */
const SWAY_RADPS = 0.4;

/** 0…1 */
export const holeBlow = (depth: number, speed: number): number =>
  (Math.min(depth / DEEPEST_HOLE_M, 1) * Math.min(Math.max(speed - SOFT_MPS, 0), HARD_MPS)) /
  HARD_MPS;

export function createHoleRide(holes: RoadHoles) {
  const inside = [false, false, false, false];
  let rate = 0;
  let swayRate = 0;
  return {
    /** The body over its usual height, m. */
    lift: 0,
    /** Roll of a body on worn springs, + = right side up, rad. */
    sway: 0,
    /** 0 = a sound suspension, 1 = none left (suspension.ts). */
    slack: 0,
    reset() {
      inside.fill(false);
      rate = swayRate = this.lift = this.sway = 0;
    },
    /** One substep of the wheels; returns the hardest new blow, 0…1. */
    step(x: number, z: number, yaw: number, base: number, speed: number): number {
      let hardest = 0;
      const inset = 2 * WHEEL_INSET_M;
      wheelContactPoints(x, z, yaw, base + inset, TRACK_M + inset).forEach((wheel, i) => {
        const depth = holes.depthAt(wheel.x, wheel.z);
        if (depth > 0 && !inside[i]) {
          const blow = holeBlow(depth, speed);
          hardest = Math.max(hardest, blow);
          swayRate += SWAY_RADPS * blow * this.slack * (i % 2 ? 1 : -1);
        }
        inside[i] = depth > 0;
      });
      rate += THROW_MPS * hardest;
      return hardest;
    },
    settle(dt: number) {
      const damping = DAMPING * dampingOf(this.slack);
      rate -= (this.lift * SPRING + rate * damping) * dt;
      this.lift += rate * dt;
      swayRate -= (this.sway * SPRING + swayRate * damping) * dt;
      this.sway += swayRate * dt;
    },
  };
}
