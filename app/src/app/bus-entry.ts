// Blend the boarding clips towards the fitted car and bus seat positions.
// At the door, blend back to the original hand, step and landing positions.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { driverSeat, routeBusKind } from '../bus/seats';
import { CAR_CABINS, carDriverSeat, fitDriverSeat, seatTravel } from '../traffic/car-cabin';
import type { CarDoor } from '../traffic/car-doors';
import {
  boardingClip,
  sceneYaw,
  SEATED_S,
  type CarPoint,
  type EntryClip,
} from '../drive/car-entry';
import type { FleetCar } from '../drive/car-fleet';
import { easeProgress } from '../game/motion';
import type { ClipName, ClipPlace } from '../render/avatars/people-clips';

interface Actor {
  placeIn(name: ClipName, at: number): ClipPlace | null;
}
type Action = EntryClip | 'carjack_npc';
/** Interval of the step between the ground and the high seat in each clip, s. */
const STEP: Record<Action, readonly [number, number]> = {
  car_enter: [1.52, 2.85],
  carjack_player: [2.78, 4.16],
  carjack_npc: [2.48, 1.56],
};

export function busEntry(car: FleetCar, actor: Actor, base: CarPoint, action: Action, at: number) {
  const kind = routeBusKind(car.model);
  if (!kind) return;
  const [start, end] = STEP[action];
  const share = easeProgress((at - start) / (end - start));
  if (!share) return;
  // The pedestrian renderer may still be allocating the new driver's row
  // on the first frame. Use the reference body until their own clip is ready.
  const hip = actor.placeIn('carjack_npc_high', 0) ?? { x: 0.34, y: -0.31, z: -0.116, hipM: 0.97 };
  const seat = driverSeat(kind);
  if (action !== 'carjack_npc') fitDriverSeat(seat, seatTravel(hip.hipM ?? 0.97));
  const world = Vector3.TransformCoordinatesFromFloatsToRef(
    seat.x,
    seat.y,
    seat.z,
    car.mesh.computeWorldMatrix(),
    new Vector3(),
  );
  const c = Math.cos(car.yaw),
    s = Math.sin(car.yaw);
  const x = world.x + hip.x * c + hip.z * s;
  const z = world.z - hip.x * s + hip.z * c;
  return {
    x: base.x + (x - base.x) * share,
    z: base.z + (z - base.z) * share,
    y: world.y - hip.y - (hip.hipM ?? 0.97),
    share,
  };
}

/** Align the start of the exit and the end of the entry to the same seat as
 * the driver in traffic. The door, hand contact and pavement keep their marks. */
export function entrySeat(
  car: FleetCar,
  door: CarDoor,
  actor: Actor,
  base: CarPoint,
  action: Action,
  at: number,
) {
  const cabin = CAR_CABINS[car.model ?? 'hero/' + car.kind];
  if (!cabin) return busEntry(car, actor, base, action, at);
  const [start, end] = STEP[action];
  const share = easeProgress((at - start) / (end - start));
  if (!share) return;
  const when = action === 'carjack_npc' ? 0 : SEATED_S[action];
  const hip = actor.placeIn(boardingClip(door, action), when);
  if (!hip) return;
  const seat = carDriverSeat(cabin);
  if (action !== 'carjack_npc') fitDriverSeat(seat, seatTravel(hip.hipM ?? 0.97));
  const c = Math.cos(car.yaw),
    s = Math.sin(car.yaw);
  const yaw = car.yaw + sceneYaw(door);
  const x = car.x + c * seat.x + s * seat.z + Math.cos(yaw) * hip.x + Math.sin(yaw) * hip.z;
  const z = car.z + c * seat.z - s * seat.x + Math.cos(yaw) * hip.z - Math.sin(yaw) * hip.x;
  return {
    x: base.x + (x - base.x) * share,
    z: base.z + (z - base.z) * share,
    y: car.y + seat.y - hip.y - (hip.hipM ?? 0.97),
    share,
  };
}
