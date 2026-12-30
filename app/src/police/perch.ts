// A player over the street: on a car they are within reach, on a low roof the police wait by its
// wall like on a bank, higher up nobody sees them. Pure.
import type { Point } from './route';
import { nearestBank } from './shore';

/** The police see who stands on a roof up to this high, m. */
const LOW_ROOF_M = 5;
/** Somebody up to this high, such as on a car, is within the reach of an officer, m. */
const PULL_DOWN_M = 1.9;

export const withinReach = (heightM: number): boolean => heightM < PULL_DOWN_M;
export const onLowRoof = (heightM: number): boolean =>
  heightM >= PULL_DOWN_M && heightM < LOW_ROOF_M;

export interface Perch {
  /** Where they wait: by the wall under the player; null while nobody knows of them. */
  at(): Point | null;
  /**
   * `up` is the player on a low roof. The roof itself is behind its wall: who sees the wall sees
   * who stands over it. Returns whether anybody does, null when there is no such player.
   */
  look(
    up: Point | null,
    blocked: (x: number, z: number) => boolean,
    sees: (wall: Point) => boolean,
  ): boolean | null;
  clear(): void;
}

export function createPerch(): Perch {
  let perch: Point | null = null;
  return {
    at: () => perch,
    look(up, blocked, sees) {
      const wall = up && nearestBank(blocked, up, perch);
      const seen = wall ? sees(wall) : null;
      perch = wall && (seen || perch) ? wall : null;
      return seen;
    },
    clear() {
      perch = null;
    },
  };
}
