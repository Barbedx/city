import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { handlebar } from '../../drive/ride-fit';
import { isMotor, type RideKind } from '../../drive/ride-spots';
import { BONE } from './people-bones';
import { handleContact, reach } from './reach';

export const MAN_HIP_M = 1.039;
export interface RidingPose {
  kind: RideKind;
  steer: number;
  lean: number;
  pitch?: number;
  axle?: { y: number; z: number } | undefined;
}
/** Translate the origin so the pitched frame and its rider rotate about the rear hub. */
export function pivotRide(
  at: { x: number; y: number; z: number },
  yaw: number,
  ride: RidingPose,
  scale: number,
) {
  const { pitch, axle } = ride;
  if (!pitch || !axle) return;
  const s = Math.sin(pitch),
    c = 1 - Math.cos(pitch);
  const back = (axle.z * c - axle.y * s) * scale;
  at.x += Math.sin(yaw) * back;
  at.z += Math.cos(yaw) * back;
  at.y += (axle.y * c + axle.z * s) * scale;
}
const ankle = new Vector3(),
  before = new Vector3();

// The figure faces +Z locally. The vehicle and these targets use the same hip scale.
export function rideContact(
  { kind, steer }: RidingPose,
  hipM: number,
  place: Float64Array,
  turn: Float64Array,
) {
  const factor = hipM / MAN_HIP_M;
  const bar = handlebar(kind),
    s = Math.sin(steer),
    c = Math.cos(steer);
  for (const left of [true, false]) {
    const side = left ? 1 : -1,
      off = bar.forward - bar.pivot,
      x = bar.half * side;
    handleContact(
      {
        left,
        weight: 1,
        x: (x * c - off * s) * factor,
        z: (bar.pivot + x * s + off * c) * factor,
        y: bar.height * factor,
      },
      1,
      place,
      turn,
    );
    if (!isMotor(kind)) continue;
    const thigh = left ? BONE.thigh_l : BONE.thigh_r,
      i = (thigh + 2) * 3;
    Vector3.FromArrayToRef(place, i, before);
    ankle
      .set(side * (kind === 'ural' ? 0.276 : 0.205), 0.407, kind === 'harley' ? 0.21 : 0.072)
      .scaleInPlace(factor);
    reach(thigh, ankle, 1, place, turn);
    // Keep toe and heel together when moving the ankle to the footrest.
    place[i + 3]! += place[i]! - before.x;
    place[i + 4]! += place[i + 1]! - before.y;
    place[i + 5]! += place[i + 2]! - before.z;
  }
}
