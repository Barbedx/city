// Work for the town instead of the cell: litter lies about in the yard of the station, goes into
// the bag of whoever walks up to it, and at the bins every piece goes into the right one. What lies
// where (plan metres of site/police/plan.ts), what is done, and the fine that buys the player out.
// What belongs where is in litter.ts. Pure.
import { BINS, THINGS, type BinId, type Litter } from './litter';

export interface Spot {
  u: number;
  v: number;
}
export interface Lying extends Spot {
  kind: Litter;
}

const at = (kind: Litter, u: number, v: number): Lying => ({ kind, u, v });

/** The first ones make a small mess all over the yard, the rest makes it thicker. */
export const LITTER: readonly Lying[] = [
  at('bottle', 8.2, -4.4),
  at('schedule', 12.2, -7.4),
  at('battery', 15.2, -5),
  at('pizza', 18.6, -7),
  at('apple', 6.2, -7),
  at('receipt', 18, -4),
  at('jar', 5.8, -2.4),
  at('sack', 13.4, -4),
  at('mirror', 19.8, -5.2),
  at('beet', 10, -8.2),
  at('exam', 2, -8.9),
  at('cup', 15.6, -7.8),
  at('thermometer', 2, -2),
  at('plate', 8.2, -6.8),
  at('lemonade', 17, -5.8),
  at('peel', -2, -5.4),
];
/** The wind takes the empty sack away from the player so often before it can be caught. */
export const SACK_HOPS: readonly Spot[] = [
  { u: 15.2, v: -6.4 },
  { u: 11.6, v: -5.2 },
];
/** Pieces of a small, a middling and a large mess. */
const SIZES = [8, 12, 16] as const;

/** The place in front of the bins, which stand in a row behind it, this far apart. */
export const BIN: Spot = { u: 15.4, v: -2.7 };
const ROW_V = -1.3;
const BIN_STEP_M = 0.85;
export const binSpot = (id: BinId): Spot => ({
  u: BIN.u + (BINS.findIndex(bin => bin.id === id) - (BINS.length - 1) / 2) * BIN_STEP_M,
  v: ROW_V,
});
export const BIN_REACH_M = 2.1;
export const BAG_HOLDS = 4;
/** Litter this near goes into the bag; more for somebody who finds none. */
export const REACH_M = 1.1;
export const HELP_REACH_M = 2.2;

/** The player starts here, with room for the camera between them and the porch. */
export const WORK_STAND: Spot = { u: 10, v: -6 };

/** Nothing picked up for so long: the first hint, the last warning, and back to the cell, s. */
export const HELP_AFTER_S = 12;
export const WARN_AFTER_S = 45;
export const IDLE_MOST_S = 60;

/** Outside the gate this long is an escape, s. */
export const AWAY_S = 10;
/** An escape from work is worth so many stars. */
export const ESCAPE_STARS = 2;

/** The fenced yard with a step to spare at its gates. */
export const inYard = (u: number, v: number): boolean => u > -3.6 && u < 21.6 && v > -10.6;

/** What an arrest counts for, 0…4: a star less for whoever gave up. */
const weight = (stars: number, surrendered: boolean): number =>
  Math.min(4, Math.max(0, Math.max(1, stars) - 1 - Number(surrendered)));

/** Up to two stars a small work, three a middling, four and five a large one. */
export const sizeFor = (stars: number, surrendered: boolean): 0 | 1 | 2 =>
  Math.max(0, Math.min(2, weight(stars, surrendered) - 1)) as 0 | 1 | 2;
export const piecesFor = (stars: number, surrendered: boolean): number =>
  SIZES[sizeFor(stars, surrendered)];

/** ₴. A taxi order brings 50 to 130, and a new player has 200. */
const FINES = [50, 100, 200, 300, 400] as const;
export const fineFor = (stars: number, surrendered: boolean): number =>
  FINES[weight(stars, surrendered)]!;

/** Where each piece is. */
export const enum Place {
  Ground,
  Bag,
  Bin,
}
export type Work = Place[];

export const createWork = (pieces: number): Work =>
  Array.from({ length: pieces }, () => Place.Ground);

const count = (work: Work, place: Place): number => work.filter(p => p === place).length;
export const inBag = (work: Work): number => count(work, Place.Bag);
export const onGround = (work: Work): number => count(work, Place.Ground);
export const workDone = (work: Work): boolean => work.every(place => place === Place.Bin);
export const bagFull = (work: Work): boolean => inBag(work) >= BAG_HOLDS;
/** Share of the work still to do, 0…1. */
export const workLeft = (work: Work): number => 1 - count(work, Place.Bin) / work.length;

const metres = (a: Spot, b: Spot): number => Math.hypot(a.u - b.u, a.v - b.v);

/** Where to go now: the bin, the nearest piece on the ground, or nowhere. */
export function goal(work: Work, from: Spot, pieces: readonly Spot[]): Spot | null {
  if (bagFull(work) || (inBag(work) > 0 && onGround(work) === 0)) return BIN;
  let best: Spot | null = null;
  work.forEach((place, i) => {
    const spot = pieces[i]!;
    if (place === Place.Ground && (!best || metres(spot, from) < metres(best, from))) best = spot;
  });
  return best;
}

/** Puts what is within reach into the bag; returns the pieces. */
export function pickUp(
  work: Work,
  from: Spot,
  pieces: readonly Spot[],
  reachM = REACH_M,
): number[] {
  const picked: number[] = [];
  work.forEach((place, i) => {
    if (place !== Place.Ground || bagFull(work) || metres(pieces[i]!, from) > reachM) return;
    work[i] = Place.Bag;
    picked.push(i);
  });
  return picked;
}

export const atBins = (from: Spot): boolean => metres(BIN, from) <= BIN_REACH_M;

/** The piece to sort next; null when the bag is empty. */
export function nextToSort(work: Work): number | null {
  const next = work.indexOf(Place.Bag);
  return next < 0 ? null : next;
}

/** Puts a piece of the bag into a bin; a wrong one gives it back. */
export function sortInto(work: Work, piece: number, bin: BinId): boolean {
  if (work[piece] !== Place.Bag || THINGS[LITTER[piece]!.kind].bin !== bin) return false;
  work[piece] = Place.Bin;
  return true;
}

/** What was in the bag of somebody who ran lies in the yard again. */
const dropped = (work: Work): Work =>
  work.map(place => (place === Place.Bag ? Place.Ground : place));

/** Who comes to the station by themselves finds half of what is left done. */
export function forgiveWork(work: Work): Work {
  const left = work.flatMap((place, i) => (place === Place.Bin ? [] : [i]));
  const forgiven = new Set(left.slice(Math.ceil(left.length / 2)));
  return work.map((place, i) => (forgiven.has(i) ? Place.Bin : place));
}

/** What a new arrest costs somebody who ran from the work: the rest of it, or more for more stars. */
export const workAfter = (owed: Work | null, stars: number, surrendered: boolean): Work =>
  owed && stars <= ESCAPE_STARS ? dropped(owed) : createWork(piecesFor(stars, surrendered));

export const packWork = (work: Work): string => work.join('');
/** Work out of the storage; null when it is not one or nothing is left of it. */
export function parseWork(value: unknown): Work | null {
  if (typeof value !== 'string' || !/^[012]+$/.test(value)) return null;
  if (!SIZES.some(size => size === value.length)) return null;
  const work = [...value].map(Number) as Work;
  return workDone(work) || inBag(work) > BAG_HOLDS ? null : work;
}
