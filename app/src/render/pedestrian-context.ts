import { jump } from '../drive/context/jump';
import { sit } from '../drive/context/sit';
import type { Ground } from '../drive/context/seats';
import { pedestrianHeight } from './pedestrian-place';
import type { SimPed } from './pedestrian-sim';

const TRIES_PER_STEP = 2,
  LONG_PAUSE_S = 5,
  ADULT_M = 1.7;
const scale = (ped: SimPed) => pedestrianHeight(ped.variantId) / ADULT_M;

export function cancelMovement(ped: SimPed) {
  ped.movement?.cancel(true);
  delete ped.movement;
}

/** Stable order is the sim's insertion order. A deferred walker keeps their intent, not a place. */
export function pedestrianContext(world: Ground, radius: number, rejoin: (ped: SimPed) => void) {
  let remaining = 0;
  return {
    begin() {
      remaining = TRIES_PER_STEP;
    },
    cross(ped: SimPed, speed: number) {
      if (!remaining) return true;
      remaining--;
      const along = speed * ped.dir;
      const plan = jump(world, ped, scale(ped), radius, ped.laneX * along, ped.laneZ * along);
      if (!plan) return false;
      ped.movement = plan;
      return true;
    },
    advance(ped: SimPed, dt: number) {
      const { mood } = ped;
      if (mood.waitS <= 0) ped.restTried = false;
      if (
        !ped.movement &&
        remaining &&
        !ped.restTried &&
        mood.waitS >= LONG_PAUSE_S &&
        !ped.guest &&
        !ped.hurryS &&
        !mood.follows &&
        typeof world.city.thingsNear === 'function'
      ) {
        remaining--;
        ped.restTried = true;
        const plan = sit(world, ped, scale(ped), radius);
        if (plan) ped.movement = plan;
      }
      const plan = ped.movement;
      if (!plan) return false;
      if (plan.kind === 'sit' && (ped.hurryS > 0 || mood.waitS <= 0)) plan.cancel();
      const { x, z } = ped;
      const active = plan.step(dt);
      const moved = Math.hypot(ped.x - x, ped.z - z);
      ped.walking = moved > 0 && !ped.sitting;
      if (ped.walking) ped.distanceWalked += moved;
      if (!active) {
        delete ped.movement;
        rejoin(ped);
      }
      return true;
    },
  };
}
