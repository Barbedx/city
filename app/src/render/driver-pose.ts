// Seated occupants use the same car and bus geometry on the pavement and in the player's renderer.
import {
  COLUMN_TILT_RAD,
  RIM_M,
  WHEEL_BELOW_EYE_M,
  WHEEL_FORWARD_M,
  carpetHeight,
  carDriverSeat,
  fitDriverSeat,
  seatTravel,
  WHEEL_TURN_LIMIT,
  STEER_RATIO,
  type CarCabin,
} from '../traffic/car-cabin';
import { type Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { cabOffset, DRIVER_X_M, driverSeat, SHAPES } from '../bus/seats';
import type { BusKind } from '../bus/types';
import type { CrowdRig, CrowdPose } from './avatars/crowd-pose';
import { seatedLegs } from './avatars/seat-pose';
import { clipPlace, hasClip } from './avatars/people-clips';
import type { HandTarget } from './avatars/reach';
import {
  steeringAngle,
  GRIP_RANGE_M,
  COLUMN_ANGLE_RAD,
  RIM_RADIUS_M,
  RIM_FROM_NOSE_M,
  RIM_ABOVE_FLOOR_M,
} from './bus-dashboard';

export const SEATED = 'carjack_npc_high'; // First frame: two hands on the wheel.

const RIDING = 'sit_bench';

export type Seat = BusKind | CarCabin;
export interface DriverPose {
  kind: Seat;
  rig: CrowdRig;
  pose: CrowdPose;
  local: Vector3;
  travel: number;
  left: HandTarget;
  right: HandTarget;
}
export function driverPose(kind: Seat, rig: CrowdRig, pose: CrowdPose): DriverPose {
  const { clips } = rig;
  const car = typeof kind !== 'string';
  const rides = car && kind.x < 0;
  pose.act =
    rides && hasClip(clips, RIDING)
      ? RIDING
      : car && hasClip(clips, 'carjack_npc_low')
        ? 'carjack_npc_low'
        : SEATED;
  pose.actWeight = 1;
  const hip = clipPlace(clips, pose.act, 0);
  const height = rig.hipM * pose.scale;
  const seat = typeof kind === 'string' ? driverSeat(kind) : carDriverSeat(kind);
  const travel = rig.body ? seatTravel(height) : 0;
  fitDriverSeat(seat, travel);
  const local = new Vector3(
    seat.x + hip.x * height,
    seat.y - (1 + hip.y) * height,
    seat.z + hip.z * height,
  );
  if (car) pose.legs = seatedLegs(carpetHeight(kind) + 0.01 - local.y, pose.scale);
  const hand = { x: 0, y: 0, z: 0, weight: 1 };
  return {
    kind,
    rig,
    pose,
    local,
    travel,
    left: { ...hand, left: true, grip: new Quaternion() },
    right: { ...hand, left: false, grip: new Quaternion() },
  };
}

// Calibrated to the relaxed curl of the shared hand mesh. In wheel coordinates
// the knuckles face out, fingers behind the rim and thumbs on its inner edge.
// Reflect across the wheel centre to fit the opposite hand.
const LEFT = new Quaternion(-0.1801, 0.7788, 0.5948, 0.0857).normalize();
const RIGHT = new Quaternion(LEFT.x, -LEFT.y, -LEFT.z, LEFT.w);
const steering = new Quaternion(),
  offset = new Vector3();
function placeWrist(hand: HandTarget, hip: number) {
  const rotation = hand.grip!;
  steering.multiplyToRef(hand.left ? LEFT : RIGHT, rotation);
  // Centre of the closed grip from the wrist in bind pose, per metre of hip height.
  offset
    .set(hand.left ? -0.01 : 0.01, -0.071, 0.073)
    .scaleInPlace(hip)
    .applyRotationQuaternionInPlace(rotation);
  hand.x -= offset.x;
  hand.y -= offset.y;
  hand.z -= offset.z;
}

// Reach is solved before the crowd pose turns into the bus's frame. In
// body space the person faces +z and the left hand is at positive x.
function grip(driver: DriverPose, kind: Seat, steer: number, near: boolean) {
  const { pose, local, left, right } = driver;
  pose.target = near ? left : undefined;
  pose.secondTarget = near ? right : undefined;
  if (!near) return;
  const bus = typeof kind === 'string';
  const a = bus
    ? steeringAngle(steer)
    : Math.max(-WHEEL_TURN_LIMIT, Math.min(WHEEL_TURN_LIMIT, steer * STEER_RATIO));
  const radius = bus ? RIM_RADIUS_M : RIM_M;
  const x = radius * Math.cos(a),
    rise = radius * Math.sin(a);
  const tilt = bus ? Math.PI / 2 - COLUMN_ANGLE_RAD : COLUMN_TILT_RAD;
  const offset = bus ? cabOffset(SHAPES[kind]) : null;
  const across = local.x - (bus ? DRIVER_X_M + offset!.x : -kind.x);
  left.x = across + x;
  right.x = across - x;
  const y =
    (bus ? SHAPES[kind].floor + RIM_ABOVE_FLOOR_M + offset!.y : kind.eye - WHEEL_BELOW_EYE_M) -
    local.y;
  left.y = y - rise * Math.cos(tilt);
  right.y = y + rise * Math.cos(tilt);
  const z =
    local.z +
    (bus ? SHAPES[kind].length / 2 - RIM_FROM_NOSE_M - offset!.z : WHEEL_FORWARD_M - kind.z);
  left.z = z - rise * Math.sin(tilt);
  right.z = z + rise * Math.sin(tilt);
  Quaternion.RotationYawPitchRollToRef(Math.PI, -tilt, a, steering);
  const hip = driver.rig.hipM * pose.scale;
  placeWrist(left, hip);
  placeWrist(right, hip);
}

const flip = Quaternion.RotationYawPitchRoll(Math.PI, 0, 0);
const q = new Quaternion(),
  at = new Vector3();

/** Puts the body into its seat; the pose itself stays. */
export function seatDriver({ pose, local }: DriverPose, world: Matrix): void {
  // The vehicle looks towards -z and the seated clip towards +z. Keep the
  // head, hands and feet together on the same tilting frame as the seat.
  Vector3.TransformCoordinatesToRef(local, world, at);
  pose.x = at.x;
  pose.y = at.y;
  pose.z = at.z;
  Quaternion.FromRotationMatrixToRef(world, q);
  q.multiplyToRef(flip, q);
  q.normalize();
  q.toArray(pose.root);
}

/** The wheel transform and the body pose are from the same frame. */
export function steerDriver(
  driver: DriverPose,
  world: Matrix,
  steer: number,
  distance: number,
  timeS: number,
  id = 0,
  doors = 0,
) {
  const { kind, pose } = driver;
  seatDriver(driver, world);
  pose.lookYaw = -doors * 0.57 + steer * 0.61 + Math.sin(timeS * 0.93 + id) * 0.048;
  pose.lookPitch = 0.051 + Math.sin(timeS * 1.72 + id) * 0.027;
  // Whoever sits beside the driver has no wheel to hold.
  const rides = typeof kind !== 'string' && kind.x < 0;
  grip(driver, kind, steer, !rides && distance < GRIP_RANGE_M);
}
