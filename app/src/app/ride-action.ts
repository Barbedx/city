import type { RidingPose } from '../render/avatars/ride-pose';
import { followShare } from '../game/motion';
import { isMotor, hasPedals, type RideKind } from '../drive/ride-spots';
import { METRES_PER_TURN } from '../render/ride-mesh';
import { RIDE_SPECS } from '../drive/ride-motion';

export const RIDE_CLIPS = [
  'mount', 'dismount', 'ride_wait', 'bike_ride', 'scooter_start', 'scooter_stop', 'scooter_ride',
] as const; // prettier-ignore
type RideClip = (typeof RIDE_CLIPS)[number];
const ON = { bicycle: ['mount', 0, 2.5], scooter: ['scooter_start', 0, 3.1] } as const;
const OFF = { bicycle: ['dismount', 0.5, 3.53], scooter: ['scooter_stop', 2.35, 3.63] } as const;
export const transition = (kind: RideKind, on: boolean) =>
  (on ? ON : OFF)[kind === 'scooter' ? 'scooter' : 'bicycle'];
const PUSH_FROM_S = 1,
  PUSH_S = 0.68,
  PUSH_BELOW_MPS = 3.5;
const PEDAL_SETTLE_PER_S = 12;
export const COAST_TURN = 0.25;
export interface RideView extends RidingPose {
  clip: RideClip;
  timeS: number;
  metres: number;
  turns: number;
}

export function animateRide(
  view: RideView,
  distance: number,
  speed: number,
  throttle: number,
  dt: number,
) {
  const { kind } = view;
  view.metres += distance;
  const lateral = (Math.tan(view.steer) * speed * speed) / RIDE_SPECS[kind].wheelbase;
  const lean = kind === 'ural' || kind === 'scooter' ? 0 : -Math.atan(lateral / 28) * 0.71;
  view.lean += (lean - view.lean) * followShare(7, dt);
  if (isMotor(kind)) {
    // Use the level-pedals torso with both feet planted on fixed pegs.
    view.clip = 'bike_ride';
    view.timeS = COAST_TURN;
    return;
  }
  if (hasPedals(kind)) {
    if (speed < 0.2) {
      view.clip = 'ride_wait';
      view.timeS = (view.timeS + dt) % 4;
      return;
    }
    if (throttle > 0 && distance > 0) view.turns += distance / METRES_PER_TURN;
    else {
      const rest = Math.round(view.turns - COAST_TURN) + COAST_TURN;
      view.turns += (rest - view.turns) * followShare(PEDAL_SETTLE_PER_S, dt);
    }
    view.clip = 'bike_ride';
    view.timeS = ((view.turns % 1) + 1) % 1;
  } else if (speed < 0.2) Object.assign(view, { clip: 'scooter_start', timeS: PUSH_FROM_S });
  else if (throttle > 0 && speed < PUSH_BELOW_MPS) {
    const at = view.clip === 'scooter_start' ? view.timeS - PUSH_FROM_S : 0;
    Object.assign(view, { clip: 'scooter_start', timeS: PUSH_FROM_S + ((at + dt) % PUSH_S) });
  } else Object.assign(view, { clip: 'scooter_ride', timeS: (view.timeS + dt) % 4 });
}
