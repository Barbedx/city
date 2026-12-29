// The other work in the yard of the station: boulders to break into gravel. Where they lie (plan
// metres of site/police/plan.ts), how many blows each still takes, what is left. Pure.
import { ESCAPE_STARS, sizeFor, type Spot } from './community-work';

export const STONES: readonly Spot[] = [
  { u: 12.8, v: -5 },
  { u: 16.6, v: -6.6 },
  { u: 7.4, v: -6.4 },
  { u: 19, v: -3.6 },
  { u: 14.6, v: -8 },
  { u: 15.6, v: -3 },
];
export const BLOWS = 4;
/** Half the side of a boulder, and how near one has to stand to hit it, m. */
export const STONE_HALF_M = 0.4;
export const STONE_REACH_M = 1.7;
/** Boulders of a small, a middling and a large work. */
const SIZES = [4, 5, 6] as const;

/** Blows each boulder still takes. */
export type Stones = number[];
export const createStones = (count: number): Stones => Array.from({ length: count }, () => BLOWS);
export const stonesFor = (stars: number, surrendered: boolean): number =>
  SIZES[sizeFor(stars, surrendered)];

export const stonesDone = (stones: Stones): boolean => stones.every(left => left === 0);
/** Share of the work still to do, 0…1. */
export const stonesLeft = (stones: Stones): number =>
  stones.reduce((sum, left) => sum + left, 0) / (stones.length * BLOWS);

/** The nearest whole boulder, however far; null when all are gravel. */
export function nearestStone(stones: Stones, from: Spot): { index: number; metres: number } | null {
  let best: { index: number; metres: number } | null = null;
  stones.forEach((left, index) => {
    const metres = Math.hypot(STONES[index]!.u - from.u, STONES[index]!.v - from.v);
    if (left > 0 && (!best || metres < best.metres)) best = { index, metres };
  });
  return best;
}

/** What a new arrest costs somebody who ran from the work, as `workAfter`. */
export const stonesAfter = (owed: Stones | null, stars: number, surrendered: boolean): Stones =>
  owed && stars <= ESCAPE_STARS ? [...owed] : createStones(stonesFor(stars, surrendered));

/** As `forgiveWork`: half of the whole boulders are gravel already. */
export function forgiveStones(stones: Stones): Stones {
  const whole = stones.flatMap((left, i) => (left > 0 ? [i] : []));
  const forgiven = new Set(whole.slice(Math.ceil(whole.length / 2)));
  return stones.map((left, i) => (forgiven.has(i) ? 0 : left));
}

export const packStones = (stones: Stones): string => stones.join('');
/** Stones out of the storage; null when they are none or nothing is left of them. */
export function parseStones(value: unknown): Stones | null {
  if (typeof value !== 'string' || !SIZES.some(size => size === value.length)) return null;
  const stones = [...value].map(Number);
  return stones.every(left => left >= 0 && left <= BLOWS) && !stonesDone(stones) ? stones : null;
}
