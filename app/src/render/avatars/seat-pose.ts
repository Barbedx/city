// The first seated frame is static from the hips down. Plant the feet in the
// particular footwell once, then reuse the leg bones while hands and eyes move.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BONE } from './people-bones';
import { reach } from './reach';

const FIRST = BONE.thigh_l;
const SHOE_M = 0.113;
const PEDAL_M = 0.022;
const REACH_M = 0.565;

export function seatedLegs(floor: number, scale: number, pedals = true) {
  let legs: Float64Array | undefined;
  let turns: Float64Array | undefined;
  return {
    restore(place: Float64Array, turn: Float64Array) {
      if (!legs || !turns) return;
      place.set(legs, FIRST * 3);
      turn.set(turns, FIRST * 4);
      return FIRST;
    },
    fit(place: Float64Array, turn: Float64Array) {
      for (const thigh of [BONE.thigh_l, BONE.thigh_r]) {
        const right = thigh === BONE.thigh_r;
        const foot = (thigh + 2) * 3;
        const before = Vector3.FromArray(place, foot);
        const ankle = before.clone();
        ankle.y = (floor + (right && pedals ? PEDAL_M : 0)) / scale + SHOE_M;
        ankle.z = Math.min(ankle.z, place[BONE.pelvis * 3 + 2]! + REACH_M / scale);
        reach(thigh, ankle, 1, place, turn);
        // Keep the toes in the same frame as the shoe.
        const shift = Vector3.FromArray(place, foot).subtractInPlace(before);
        place[foot + 3]! += shift.x;
        place[foot + 4]! += shift.y;
        place[foot + 5]! += shift.z;
      }
      legs = place.slice(FIRST * 3);
      turns = turn.slice(FIRST * 4);
    },
  };
}
