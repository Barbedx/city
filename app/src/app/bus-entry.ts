// Adapt the high-cab boarding clips to the actual wheel and the raised deck.
// At the door, blend back to the original hand, step and landing positions.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { driverSeat, routeBusKind } from '../bus/seats';
import type { CarPoint, EntryClip } from '../drive/car-entry';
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
