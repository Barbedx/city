// The one place that decides whether what a player says has happened. Enforces ownership, seat
// rules, race state transitions, and generous lag-safe distance checks from recent `seen` reports.
import {
  FIGHT_RANGE_M,
  TAKE_CAR_RANGE_M,
  TAKE_CAR_SPEED_MPS,
  type Denial,
  type GameEvent,
  type MovedCar,
  type Player,
  type RoomRace,
} from '../../app/src/net/protocol';

export const SEEN_MAX_AGE_MS = 15_000;
export const PARK_MAX_DIST_M = 300;
export const CLAIM_MAX_DIST_M = 200;

export interface Witnessed {
  x: number;
  z: number;
  mode: string;
  at: number;
  y?: number;
  speed?: number;
}

export interface Case {
  by: Player;
  players: readonly Player[];
  cars: ReadonlyMap<string, MovedCar>;
  /** Last known places by player, for distance sanity checks. */
  seen: ReadonlyMap<number, Witnessed>;
  now?: number;
  race?: RoomRace | null;
}

const freshSeen = (
  seen: ReadonlyMap<number, Witnessed>,
  id: number,
  now?: number,
): Witnessed | null => {
  const entry = seen.get(id);
  return entry && now !== undefined && now - entry.at <= SEEN_MAX_AGE_MS ? entry : null;
};

const tooFar = (a: { x: number; z: number }, b: { x: number; z: number }, limit: number): boolean =>
  Math.hypot(a.x - b.x, a.z - b.z) > limit;

const INTERACTION_AGE_MS = 1500;
const SAME_FLOOR_M = 1.3;

const available = (p: Player): boolean => !p.away && !p.lost;
const rough = (p: Player): boolean => p.look.body !== 'boy' && p.look.body !== 'girl';
const onFoot = (p: Player): boolean => available(p) && !p.car && !p.seat;

function nearby(
  a: Witnessed | undefined,
  b: Witnessed | undefined,
  now: number | undefined,
  range: number,
): boolean {
  return (
    !!a &&
    !!b &&
    now !== undefined &&
    now - Math.min(a.at, b.at) <= INTERACTION_AGE_MS &&
    a.y !== undefined &&
    b.y !== undefined &&
    Math.abs(a.y - b.y) <= SAME_FLOOR_M &&
    !tooFar(a, b, range)
  );
}

/** Null: it has happened. */
export function judge(
  event: GameEvent,
  { by, players, cars, seen, now, race }: Case,
): Denial | null {
  switch (event.k) {
    case 'takeCar': {
      const other = players.find(p => p.id === event.driver);
      const car = cars.get(event.key);
      const from = seen.get(by.id);
      const to = seen.get(event.driver);
      if (!other?.car || !available(other) || car?.by !== other.id) return 'busy';
      if (
        !onFoot(by) ||
        !rough(by) ||
        from?.mode !== 'foot' ||
        to?.mode !== 'car' ||
        (to.speed ?? Infinity) > TAKE_CAR_SPEED_MPS ||
        !nearby(from, to, now, TAKE_CAR_RANGE_M) ||
        tooFar(to, event.spot, 2) ||
        Math.abs(to.y! - event.spot.y) > SAME_FLOOR_M
      )
        return 'wrong';
      return null;
    }
    case 'swing':
      return onFoot(by) && rough(by) && seen.get(by.id)?.mode === 'foot' ? null : 'wrong';
    case 'blow': {
      const target = players.find(p => p.id === event.target);
      const from = seen.get(by.id);
      const to = seen.get(event.target);
      return target &&
        target !== by &&
        onFoot(by) &&
        onFoot(target) &&
        rough(by) &&
        rough(target) &&
        from?.mode === 'foot' &&
        to?.mode === 'foot' &&
        nearby(from, to, now, FIGHT_RANGE_M)
        ? null
        : 'wrong';
    }
    case 'custodyCar': {
      const from = freshSeen(seen, by.id, now);
      return event.spot && (!from || tooFar(from, event.spot, PARK_MAX_DIST_M)) ? 'wrong' : null;
    }
    case 'drive': {
      if (by.seat) return 'wrong';
      const moved = event.key === null ? undefined : cars.get(event.key);
      if (moved && !moved.spot) return 'busy';
      const bySeen = moved?.spot ? freshSeen(seen, by.id, now) : null;
      if (moved?.spot && bySeen && tooFar(moved.spot, bySeen, CLAIM_MAX_DIST_M)) return 'wrong';
      return null;
    }
    case 'park': {
      if (!by.car) return 'wrong';
      const bySeen = freshSeen(seen, by.id, now);
      if (bySeen && tooFar(event.spot, bySeen, PARK_MAX_DIST_M)) return 'wrong';
      return null;
    }
    case 'wreck':
      return by.car ? null : 'wrong';
    case 'sit': {
      const driver = players.find(player => player.id === event.driver);
      if (!driver?.car || driver.id === by.id || by.car) return 'wrong';
      const taken = players.some(
        ({ id, seat }) =>
          id !== by.id && seat?.driver === event.driver && seat.place === event.place,
      );
      if (taken) return 'busy';
      const bySeen = freshSeen(seen, by.id, now);
      const driverSeen = freshSeen(seen, driver.id, now);
      if (bySeen && driverSeen && tooFar(bySeen, driverSeen, CLAIM_MAX_DIST_M)) return 'wrong';
      return null;
    }
    case 'stand':
      return by.seat ? null : 'wrong';
    case 'raceStart':
      return null;
    case 'raceCancel':
      return race ? null : 'wrong';
    case 'raceCp': {
      if (!race || now === undefined || now < race.goAt) return 'wrong';
      const entry = race.players.find(p => p.id === by.id);
      if (!entry || entry.dnf || entry.finishMs !== null) return 'wrong';
      return event.cp === entry.nextCp && event.cp < race.checkpoints - 1 ? null : 'wrong';
    }
    case 'raceFinish': {
      if (!race || now === undefined || now < race.goAt) return 'wrong';
      const entry = race.players.find(p => p.id === by.id);
      if (!entry || entry.dnf || entry.finishMs !== null) return 'wrong';
      return entry.nextCp === race.checkpoints - 1 ? null : 'wrong';
    }
    case 'raceDnf': {
      if (!race) return 'wrong';
      const entry = race.players.find(p => p.id === by.id);
      return entry && !entry.dnf && entry.finishMs === null ? null : 'wrong';
    }
    default:
      return null;
  }
}
