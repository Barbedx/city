// One incoming attack at a time, even at five stars. A warning follows the
// player briefly, then freezes on the ground so a change of course can dodge it.
import type { Point } from '../police/route';

export type Unit = 'tank' | 'helicopter';
export const DEPLOY_STARS = 3;
export const ARMS = {
  tank: {
    minM: 13,
    rangeM: 92,
    warningS: 2.6,
    lockedS: 1.05,
    flightS: 0.42,
    radiusM: 3.65,
    damage: 36,
  },
  helicopter: {
    minM: 0,
    rangeM: 80,
    warningS: 2.2,
    lockedS: 0.72,
    flightS: 0.31,
    radiusM: 2.4,
    damage: 21,
  },
} as const;
const FIRST_S = 2.2;
const INTERVAL_S = [4.5, 3.4, 2.5];
const REACQUIRE_S = 1.3;
const SELECT_S = 0.18;
const MAX_LEAD_M = 6;
const LEAD_S = 0.52;

export type Position = Point & { y: number };
export type Attack = {
  unit: Unit;
  target: Point;
  leftS: number;
  phase: 'track' | 'locked' | 'flight';
  origin: Position | null;
};
export type Frame = {
  dt: number;
  stars: number;
  /** Null when the player is sheltered or has stopped resisting. */
  player: Point | null;
  velocity: Point;
  canSee(unit: Unit, target: Point): boolean;
  muzzle(unit: Unit): Position;
  fired(shot: Attack): void;
  landed(shot: Attack, damage: number): void;
};

export function inRange(unit: Unit, from: Point, at: Point) {
  const d = Math.hypot(at.x - from.x, at.z - from.z);
  const arm = ARMS[unit];
  return d >= arm.minM && d <= arm.rangeM;
}

export function createEngagement() {
  let shot: Attack | null = null;
  let next: Unit = 'tank';
  let waitS = FIRST_S;
  function reset() {
    shot = null;
    waitS = FIRST_S;
    next = 'tank';
  }
  function breakContact() {
    shot = null;
    waitS = Math.max(waitS, REACQUIRE_S);
  }
  return {
    reset,
    current: () => shot,
    step({ dt, stars, player, velocity, canSee, muzzle, fired, landed }: Frame) {
      if (stars < DEPLOY_STARS) return reset();
      waitS -= dt;
      if (!player) return breakContact();
      if (!shot) {
        if (waitS > 0) return;
        const other = next === 'tank' ? 'helicopter' : 'tank';
        const unit = canSee(next, player) ? next : canSee(other, player) ? other : null;
        if (!unit) {
          waitS = SELECT_S;
          return;
        }
        shot = {
          unit,
          target: { ...player },
          leftS: ARMS[unit].warningS,
          phase: 'track',
          origin: null,
        };
      }
      const { unit, target } = shot;
      const arm = ARMS[unit];
      if (!canSee(unit, player)) return breakContact();
      if (shot.phase === 'track') {
        const lead = Math.min(LEAD_S, MAX_LEAD_M / (Math.hypot(velocity.x, velocity.z) || 1));
        target.x = player.x + velocity.x * lead;
        target.z = player.z + velocity.z * lead;
        if (!canSee(unit, target)) {
          target.x = player.x;
          target.z = player.z;
        }
      }
      shot.leftS -= dt;
      if (shot.phase === 'track' && shot.leftS <= arm.lockedS) shot.phase = 'locked';
      if (shot.leftS > 0) return;
      if (!canSee(unit, target)) return breakContact();
      if (shot.phase !== 'flight') {
        shot.phase = 'flight';
        shot.leftS = arm.flightS;
        shot.origin = muzzle(unit);
        next = unit === 'tank' ? 'helicopter' : 'tank';
        fired(shot);
        return;
      }
      const offset = Math.hypot(target.x - player.x, target.z - player.z);
      const damage = offset <= arm.radiusM ? arm.damage : 0;
      const impact = shot;
      shot = null;
      waitS = INTERVAL_S[stars - DEPLOY_STARS] ?? INTERVAL_S[0]!;
      landed(impact, damage);
    },
  };
}
