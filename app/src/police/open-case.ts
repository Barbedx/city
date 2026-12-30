// A chase one can shake off, and what stays after it. Officers who saw the player go into a house
// wait at its door for a while; whoever gets away from two stars or more has an open case until an
// arrest or a visit to the station. Pure.

/** The longest wait at a door, s: a house with one way out is no trap. */
export const DOOR_WAIT_S = 20;
/** Getting away from fewer stars leaves nothing behind. */
export const CASE_STARS = 2;
/** An officer this near, for so long, knows the face from the case. */
export const KNOWN_WITHIN_M = 15;
export const KNOWN_AFTER_S = 2;

interface Point {
  x: number;
  z: number;
}

export interface Pursuit {
  /** The door the police wait at, and for how long yet. */
  door: (Point & { leftS: number }) | null;
  inside: boolean;
  /** Most stars of this chase. */
  peak: number;
  /** Stars the player has got away from; 0 = no case. */
  caseStars: number;
  /** How long an officer has been looking at the player of an open case, s. */
  knownS: number;
}

export const createPursuit = (caseStars = 0): Pursuit => ({
  door: null,
  inside: false,
  peak: 0,
  caseStars,
  knownS: 0,
});

/**
 * One step of the wait. `street` is the door on the outside while the player is in a house, else
 * null; `seen` tells whether the police saw them at the last look. True while they wait.
 */
export function stepDoor(
  pursuit: Pursuit,
  dt: number,
  street: Point | null,
  seen: boolean,
  stars: number,
): boolean {
  if (!street || stars === 0) {
    pursuit.inside = street !== null;
    pursuit.door = null;
    return false;
  }
  if (!pursuit.inside) {
    pursuit.inside = true;
    if (seen) pursuit.door = { x: street.x, z: street.z, leftS: DOOR_WAIT_S };
  }
  if (!pursuit.door) return false;
  pursuit.door.leftS -= dt;
  if (pursuit.door.leftS > 0) return true;
  pursuit.door = null;
  return false;
}

/** Follows the stars; true in the step in which the chase is lost and a case stays open. */
export function stepCase(pursuit: Pursuit, stars: number): boolean {
  if (stars > 0) {
    pursuit.peak = Math.max(pursuit.peak, stars);
    return false;
  }
  const { peak } = pursuit;
  pursuit.peak = 0;
  if (peak < CASE_STARS) return false;
  pursuit.caseStars = Math.max(pursuit.caseStars, peak);
  return true;
}

/**
 * What a reload comes back to: the open case, or the one this chase would leave. Starting the page
 * again is no way to get away.
 */
export const caseToKeep = ({ caseStars, peak }: Pursuit): number =>
  Math.max(caseStars, peak < CASE_STARS ? 0 : peak);

/** True in the step in which an officer near enough has recognised the player of an open case. */
export function stepKnown(pursuit: Pursuit, dt: number, near: boolean): boolean {
  pursuit.knownS = near && pursuit.caseStars > 0 ? pursuit.knownS + dt : 0;
  if (pursuit.knownS < KNOWN_AFTER_S) return false;
  pursuit.knownS = 0;
  return true;
}

/** Stars out of the storage. */
export function parseCase(text: string | null): number {
  const stars = Number(text);
  return Number.isInteger(stars) && stars >= CASE_STARS && stars <= 5 ? stars : 0;
}
