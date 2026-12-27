import { followShare } from '../game/motion';
// What the body and the wheels of a car do while it moves, read from its poses alone: rolled and
// steered wheels, brake lamps, and the body leaning on its springs. Only the picture: the physics
// never sees any of it.

/** Larger jumps between poses are teleports (park, board): nothing moves for them. */
const TELEPORT_M = 3;
const MAX_STEER_RAD = 0.5;
/** Follow a steering angle inferred from the path. Ignore jitter below walking pace. */
const STEER_PER_S = 21;
const MIN_STEER_MPS = 0.6;
const MAX_SPRING_STEP_S = 1 / 120;
const FULL_TURN = Math.PI * 2;

/** Lean per m/s² and its limits, rad. */
const PITCH_PER_MPS2 = 0.0062;
const ROLL_PER_MPS2 = 0.0085;
const MAX_LEAN_RAD = 0.06;
/** Spring of the body, 1/s² and 1/s: about 1.4 swings a second, two of them visible. */
const SPRING = 78;
const DAMPING = 7.2;
const LONGEST_STEP_S = 0.1;
/** The road shakes the body a little more the faster it goes, m. */
const BOB_PER_MPS = 0.00035;
const MAX_BOB_M = 0.006;
/** Measured speed follows the poses at this rate, 1/s: single uneven frames must not shake. */
const SPEED_FOLLOW_PER_S = 14;
/** Losing speed faster than coasting does, m/s². */
const BRAKING_MPS2 = 2.6;
const BRAKE_FOLLOW_PER_S = 12;

export interface CarMotionState {
  /** Rolled wheel angle, rad, and the front wheels, rad, + = left. */
  spin: number;
  steer: number;
  /** Body over the wheels: + pitch = nose down, + roll = right side up, rad; height, m. */
  pitch: number;
  roll: number;
  heave: number;
  /** 0…1. */
  brake: number;
}

export interface CarMotion {
  readonly state: CarMotionState;
  /** `wheels`: known angle of the front wheels, rad, + = left; else they follow the path. */
  step(x: number, z: number, yaw: number, dt: number, wheels?: number): void;
}

const clamp = (value: number, limit: number): number => Math.min(Math.max(value, -limit), limit);
const wrap = (angle: number): number => angle - Math.round(angle / FULL_TURN) * FULL_TURN;

export function createCarMotion(wheelRadius: number, wheelbase: number): CarMotion {
  const state: CarMotionState = { spin: 0, steer: 0, pitch: 0, roll: 0, heave: 0, brake: 0 };
  let ready = false;
  let lastX = 0,
    lastZ = 0,
    lastYaw = 0;
  let speed = 0;
  let acceleration = 0;
  let pitchRate = 0;
  let rollRate = 0;
  let distance = 0;

  const settle = (dt: number, wantPitch: number, wantRoll: number): void => {
    pitchRate += ((wantPitch - state.pitch) * SPRING - pitchRate * DAMPING) * dt;
    rollRate += ((wantRoll - state.roll) * SPRING - rollRate * DAMPING) * dt;
    state.pitch = clamp(state.pitch + pitchRate * dt, MAX_LEAN_RAD);
    state.roll = clamp(state.roll + rollRate * dt, MAX_LEAN_RAD);
  };

  return {
    state,
    step(x, z, yaw, elapsed, wheels) {
      const dt = Math.min(elapsed, LONGEST_STEP_S);
      const dx = x - lastX,
        dz = z - lastZ;
      const turn = wrap(yaw - lastYaw);
      lastX = x;
      lastZ = z;
      lastYaw = yaw;
      if (!ready || Math.hypot(dx, dz) > TELEPORT_M) {
        ready = true;
        speed = acceleration = pitchRate = rollRate = 0;
        state.pitch = state.roll = state.heave = state.brake = 0;
        if (wheels !== undefined) state.steer = wheels;
        return;
      }
      // Nose at −z locally: forward = (−sin yaw, −cos yaw).
      const heading = yaw - turn / 2;
      const travel = -dx * Math.sin(heading) - dz * Math.cos(heading);
      state.spin = (state.spin + travel / wheelRadius) % FULL_TURN;
      if (wheels !== undefined) state.steer = wheels;
      else if (dt > 0 && Math.abs(travel) > MIN_STEER_MPS * dt) {
        const target = clamp(Math.atan((turn / travel) * wheelbase), MAX_STEER_RAD);
        state.steer += (target - state.steer) * followShare(STEER_PER_S, dt);
      }
      if (!(dt > 0)) return;
      const follow = 1 - Math.exp(-dt * SPEED_FOLLOW_PER_S);
      const before = speed;
      speed += (travel / dt - speed) * follow;
      acceleration += ((speed - before) / dt - acceleration) * follow;
      // Resolve body springs at a bounded interval even when a frame is late.
      const steps = Math.ceil(dt / MAX_SPRING_STEP_S);
      const pitch = -acceleration * PITCH_PER_MPS2;
      const roll = -((speed * turn) / dt) * ROLL_PER_MPS2;
      for (let i = 0; i < steps; i++) settle(dt / steps, pitch, roll);
      distance += Math.abs(travel);
      const bob = Math.min(Math.abs(speed) * BOB_PER_MPS, MAX_BOB_M);
      state.heave = bob * (Math.sin(distance * 1.9) + 0.6 * Math.sin(distance * 4.3 + 1));
      const slowing = acceleration * Math.sign(speed) < -BRAKING_MPS2 && Math.abs(speed) > 0.4;
      state.brake += ((slowing ? 1 : 0) - state.brake) * (1 - Math.exp(-dt * BRAKE_FOLLOW_PER_S));
    },
  };
}
