import { followShare } from '../game/motion';
import { computeCarPose, WHEEL_INSET_M } from './car-ground';

/** Refresh under a stationary car as streamed road tiles replace the height grid. */
const REFRESH_S = 0.5;
const SAMPLE_TRAVEL_M = 0.16;
const TURN_RAD = 0.05;
const FOLLOW_PER_S = 16;
const TRACK_M = 1.5;

/** Only the visual transform follows the pavement. Jumps, physics, speed tables
 * and bridges keep their own height and tilt. */
export function createRoadTilt(supportAt: (x: number, z: number) => number) {
  let lastX = 0,
    lastZ = 0,
    lastYaw = 0;
  let age = Infinity;
  let pitch = 0,
    roll = 0;
  return {
    pitch: 0,
    roll: 0,
    reset() {
      age = Infinity;
      this.pitch = this.roll = 0;
    },
    update(x: number, z: number, yaw: number, base: number, dt: number) {
      age += dt;
      if (
        age >= REFRESH_S ||
        Math.abs(yaw - lastYaw) > TURN_RAD ||
        Math.abs(x - lastX) + Math.abs(z - lastZ) >= SAMPLE_TRAVEL_M
      ) {
        // computeCarPose insets the tyre centres from the supplied footprint.
        const inset = 2 * WHEEL_INSET_M;
        const pose = computeCarPose(x, z, yaw, base + inset, TRACK_M + inset, null, supportAt);
        pitch = pose.pitch;
        roll = pose.roll;
        lastX = x;
        lastZ = z;
        lastYaw = yaw;
        age = 0;
      }
      const k = followShare(FOLLOW_PER_S, dt);
      this.pitch += (pitch - this.pitch) * k;
      this.roll += (roll - this.roll) * k;
    },
  };
}
