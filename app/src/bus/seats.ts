// The places inside a bus, in its own frame: forward is -z, the doors are on the right (+x).
import { busAxles } from './ground';
import type { BusKind } from './types';

export interface BusShape {
  length: number;
  width: number;
  height: number;
  /** Height of the floor over the road, m. */
  floor: number;
  /** Middle of each door, z; the first one is the front. */
  doors: readonly number[];
}

export const SHAPES: Record<BusKind, BusShape> = {
  city: { length: 10.5, width: 2.5, height: 3.05, floor: 0.42, doors: [-3.9, 0.6] },
  intercity: { length: 11.2, width: 2.5, height: 3.25, floor: 0.8, doors: [-4.2] },
};
export const DOOR_WIDTH_M = 1.2;
export const routeBusModel = (kind: BusKind): string => `route-bus-${kind}`;
export const routeBusKind = (model?: string): BusKind | null =>
  model === 'route-bus-city' ? 'city' : model === 'route-bus-intercity' ? 'intercity' : null;

export const DRIVER_X_M = -0.697;
export const SEAT_FROM_NOSE_M = 1.162;
const DRIVER_HIP_M = 0.626;
export function driverSeat(kind: BusKind) {
  const shape = SHAPES[kind];
  return { x: DRIVER_X_M, y: shape.floor + DRIVER_HIP_M, z: -shape.length / 2 + SEAT_FROM_NOSE_M };
}

export interface Place {
  readonly x: number;
  readonly z: number;
  readonly seated: boolean;
  /** Height of this place's floor, including the platform over the wheels, m. */
  readonly floor: number;
}

export const ROW_M = 0.82;
const AXLE_PLATFORM_M = 0.328;
const SIDE_X = 0.82;
const AISLE_X = 0.38;

/** Window seats first, then aisle seats, then places to stand. */
function layout(kind: BusKind): Place[] {
  const { length, doors, floor } = SHAPES[kind];
  const axles = busAxles(length);
  const height = (z: number) =>
    kind === 'city' && axles.some(w => Math.abs(w - z) < ROW_M) ? floor + AXLE_PLATFORM_M : floor;
  const rows: number[] = [];
  for (let z = -length / 2 + 2.5; z < length / 2 - 0.6; z += ROW_M) rows.push(z);
  // The middle of the bus fills first: away from the driver, with a view to both ends.
  rows.sort((a, b) => Math.abs(a) - Math.abs(b));
  const free = (x: number, z: number): boolean =>
    x < 0 || doors.every(door => Math.abs(z - door) > DOOR_WIDTH_M / 2 + 0.3);
  const places: Place[] = [];
  for (const x of [-SIDE_X, SIDE_X, -AISLE_X, AISLE_X])
    for (const z of rows) if (free(x, z)) places.push({ x, z, seated: true, floor: height(z) });
  for (const z of [-2.6, -1.2, 0.6, 2.2]) places.push({ x: 0, z, seated: false, floor });
  return places;
}

// The two seating charts are fixed. Boarding, camera and network ticks can share them.
const charts = { city: layout('city'), intercity: layout('intercity') };
export function placesOf(kind: BusKind): readonly Place[] {
  return charts[kind];
}
