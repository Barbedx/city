// How rentals move: pedalling or motor, coasting, brakes, steering, what the
// ground and the rain take, and what throws the rider off. Pure.
import { followShare } from '../game/motion';
import type { RideKind } from './ride-spots';
import type { SurfaceKind } from './surface-kind';

interface Spec {
  /** Speeds, m/s: usual and with Shift. */
  top: number;
  sprint: number;
  accel: number;
  brake: number;
  /** Slowing with hands off, m/s². */
  coast: number;
  wheelbase: number;
  /** Share of the top speed left on soft ground. */
  ground: Readonly<Record<SurfaceKind, number>>;
}

// Arcade tuning, not factory performance. Rough tyres trade road speed for grip.
function powered(
  top: number,
  sprint: number,
  accel: number,
  wheelbase: number,
  trail = false,
): Spec {
  return {
    top,
    sprint,
    accel,
    brake: 8,
    coast: 0.8,
    wheelbase,
    ground: trail
      ? { asphalt: 1, gravel: 0.93, dirt: 0.86, grass: 0.72, field: 0.6, mud: 0.42 }
      : { asphalt: 1, gravel: 0.8, dirt: 0.68, grass: 0.48, field: 0.32, mud: 0.18 },
  };
}
export const RIDE_SPECS: Readonly<Record<RideKind, Spec>> = {
  ebike: powered(8, 10.5, 3.6, 1.1, true),
  karpaty: powered(10, 13, 3.2, 1.2),
  jog: powered(12, 15, 4.2, 1.16),
  jawa: powered(16, 22, 5, 1.36),
  ural: powered(14, 19, 4, 1.46, true),
  harley: powered(18, 26, 6.5, 1.62),
  bicycle: {
    top: 6.5, sprint: 9, accel: 3.2, brake: 5, coast: 0.3, wheelbase: 1.1,
    ground: { asphalt: 1, gravel: 0.8, dirt: 0.75, grass: 0.55, field: 0.4, mud: 0.25 },
  },
  // Small wheels and a speed limiter: smoother to start, worse off the road.
  scooter: {
    top: 6.2, sprint: 6.2, accel: 1.8, brake: 4.5, coast: 0.6, wheelbase: 1,
    ground: { asphalt: 1, gravel: 0.65, dirt: 0.6, grass: 0.4, field: 0.25, mud: 0.15 },
  },
}; // prettier-ignore

const STEER_PER_S = 8;
/** Walking the vehicle backwards, m/s. */
const BACK_MPS = 1;
const BACK_ACCEL_MPS2 = 2;
const MAX_STEER_RAD = 0.6;
/** Sideways acceleration the tyres hold when dry, m/s². */
const GRIP_MPS2 = 7;
const MAX_YAW_RAD_S = 1.9;
const HIGH_SPEED_ASSIST = 0.55;
const WET_BRAKE_LOSS = 0.4;
const WET_GRIP_LOSS = 0.35;
/** Softer ground takes more when wet. */
const WET_SOFT_LOSS = 0.3;
/** Hard braking with the bars turned on a wet road faster than this throws the rider, m/s. */
const SKID_MPS = 4.5;
const WET_ENOUGH = 0.5;
/** A wall or a car met faster than this throws the rider, m/s. */
export const CRASH_MPS = 3.5;
/** A pothole taken faster than this throws the rider, m/s. */
export const HOLE_MPS = 5.5;

const LIFT_MPS = 2.5;
const BALANCE_RAD = 0.74;
export const canLift = (kind: RideKind) => kind !== 'ural' && kind !== 'scooter';

export interface RideState {
  x: number;
  z: number;
  /** 0 looks to −z. */
  yaw: number;
  speed: number;
  /** Bars, rad, positive to the right. */
  steer: number;
  pitch?: number;
}

export interface RideInput {
  /** −1 brake … 1 go. */
  throttle: number;
  /** −1 left … 1 right. */
  steer: number;
  sprint: boolean;
  lift?: boolean;
}

/** One step; the move is left in `state`. True when the wheels slid from under the rider. */
export function stepRide(
  kind: RideKind,
  state: RideState,
  input: RideInput,
  surface: SurfaceKind,
  wet: number,
  dt: number,
): boolean {
  const spec = RIDE_SPECS[kind];
  const soft = surface !== 'asphalt';
  const factor = spec.ground[surface] * (soft ? 1 - WET_SOFT_LOSS * wet : 1);
  const top = (input.sprint ? spec.sprint : spec.top) * factor;
  const initialSpeed = state.speed;
  const braking = input.throttle < 0 && initialSpeed > 0;
  if (braking) {
    state.speed = Math.max(
      0,
      state.speed - spec.brake * (1 - WET_BRAKE_LOSS * wet) * -input.throttle * dt,
    );
  } else if (input.throttle > 0 && state.speed <= top) {
    state.speed = Math.min(top, state.speed + spec.accel * input.throttle * dt);
  } else if (input.throttle < 0) {
    state.speed = Math.max(-BACK_MPS, state.speed + BACK_ACCEL_MPS2 * input.throttle * dt);
  } else {
    // Rolling to a stand; soft ground holds the wheels, and holds them more above its top speed.
    const drag = spec.coast + (1 - factor) * 2 + (state.speed > top ? 2 : 0);
    state.speed = Math.sign(state.speed) * Math.max(0, Math.abs(state.speed) - drag * dt);
  }
  const speed = Math.abs((initialSpeed + state.speed) * 0.5);
  const lifting = canLift(kind) && input.lift && input.throttle > 0 && state.speed >= LIFT_MPS;
  const target = lifting ? BALANCE_RAD * (1 - wet * 0.35) : 0;
  const pitch = state.pitch ?? 0;
  state.pitch = pitch + (target - pitch) * followShare(lifting ? 4 : braking ? 12 : 7, dt);
  if (state.pitch < 0.001) state.pitch = 0;
  const grip =
    Math.min(Math.max(1, speed) * MAX_YAW_RAD_S, GRIP_MPS2 + speed * HIGH_SPEED_ASSIST) *
    (kind === 'ural' ? 0.78 : 1) *
    (1 - WET_GRIP_LOSS * wet);
  const limit = Math.atan((grip * spec.wheelbase) / Math.max(1, speed * speed));
  const want =
    input.steer * (1 - (0.8 * state.pitch) / BALANCE_RAD) * Math.min(MAX_STEER_RAD, limit);
  const barChange = (want - state.steer) * followShare(STEER_PER_S, dt);
  const distance = (initialSpeed + state.speed) * 0.5 * dt;
  const turn = (Math.tan(state.steer + barChange * 0.5) * distance) / spec.wheelbase;
  const heading = state.yaw - turn * 0.5;
  state.steer += barChange;
  state.yaw -= turn;
  state.x -= Math.sin(heading) * distance;
  state.z -= Math.cos(heading) * distance;
  return braking && wet > WET_ENOUGH && Math.abs(input.steer) > 0.5 && state.speed > SKID_MPS;
}

/**
 * How fast the rider meets what pushed the vehicle back by (pushX, pushZ), m/s. Taken from the
 * angle, not the depth: the first contact of a fast ride is often only a few centimetres in.
 */
export function closingSpeed({ yaw, speed }: RideState, pushX: number, pushZ: number): number {
  const push = Math.hypot(pushX, pushZ);
  if (push < 0.005) return 0;
  return Math.max(0, ((Math.sin(yaw) * pushX + Math.cos(yaw) * pushZ) * speed) / push);
}

/** A crash or a skid at `speed` hurts like a drop of this height, m. */
export const spillDrop = (speed: number): number => 1.2 + Math.max(0, speed - 3) * 0.35;
