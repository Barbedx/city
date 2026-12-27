// One bounded checkpoint for the shared street, not one message per actor. Road and pavement
// indexes refer to the common map checked at hello. Integer lengths in cm, angles in mrad.
export const STREET_RADIUS_M = 80;
export const STREET_PERIOD_MS = 2000;
export const STREET_CARS = 36;
export const STREET_PEOPLE = 32;
export type CarRow = [
  slot: number,
  edge: number,
  along: number,
  dir: number,
  seed: number,
  travel: number,
  pace: number,
  speed: number,
  wait: number,
  shift: number,
];
export type WreckRow = [
  slot: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  vx: number,
  vz: number,
  spin: number,
  damage: number,
];
export type WalkerRow = [
  id: number,
  key: number,
  path: number,
  along: number,
  dir: number,
  speed: number,
  running: number,
  yaw: number,
  wait: number,
  company: number,
  partner: number,
  follows: number,
  lane: number,
  remaining: number,
  x: number,
  z: number,
  zebra: number,
  phase: number,
  waited: number,
];
export interface Street {
  cars: CarRow[];
  wrecks: WreckRow[];
  people: WalkerRow[];
}
export interface StreetLayer<T> {
  capture(): T;
  restore(state: T, ageS: number): void;
}

const MAX_POS_CM = 2_000_000;
const MAX_ID = 0x7fffffff;
const carLimits = [
  STREET_CARS - 1,
  MAX_ID,
  MAX_POS_CM,
  -1,
  0xffffffff,
  6000,
  10000,
  6000,
  60000,
  -500,
];
const wreckLimits = [
  STREET_CARS - 1,
  -MAX_POS_CM,
  -MAX_POS_CM,
  -MAX_POS_CM,
  -6284,
  -3200,
  -3200,
  -7000,
  100,
];
const personLimits = [
  0x3fffffff,
  1023,
  MAX_ID,
  MAX_POS_CM,
  -1,
  600,
  1,
  -10000,
  60000,
  2,
  MAX_ID,
  1,
  -200,
  10000,
  -MAX_POS_CM,
  -MAX_POS_CM,
  -MAX_ID,
  4,
  6000,
];
// Negative bounds admit both signs. Never accept duplicate slots or unbounded map indexes.
function rows(input: unknown, limits: number[], max: number, ids: Set<number>): boolean {
  return (
    Array.isArray(input) &&
    input.length <= max &&
    input.every(row => {
      if (!Array.isArray(row) || row.length !== limits.length || ids.has(row[0])) return false;
      ids.add(row[0]);
      return limits.every(
        (bound, i) =>
          Number.isInteger(row[i]) && row[i] >= Math.min(0, bound) && row[i] <= Math.abs(bound),
      );
    })
  );
}
export function readStreet(value: unknown): Street | null {
  if (!value || typeof value !== 'object') return null;
  const { cars, wrecks, people } = value as Street;
  const slots = new Set<number>();
  if (
    !rows(cars, carLimits, STREET_CARS, slots) ||
    !rows(wrecks, wreckLimits, STREET_CARS, slots) ||
    !rows(people, personLimits, STREET_PEOPLE, new Set()) ||
    cars.some(row => !row[3] || row[6] < 8500) ||
    people.some(row => !row[0] || !row[4])
  )
    return null;
  return { cars, wrecks, people };
}
