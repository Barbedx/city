// The places inside a bus, in its own frame: forward is -z, the doors are on the right (+x).
import { busAxles } from './ground';
import type { BusKind } from './types';

export interface BusShape {
  van?: boolean;
  length: number;
  width: number;
  height: number;
  /** Height of the floor over the road, m. */
  floor: number;
  /** Middle of each door, z; the first one is the front. */
  doors: readonly number[];
}

export const SHAPES: Record<BusKind, BusShape> = {
  sprinter: { van: true, length: 7.37, width: 2, height: 2.82, floor: 0.61, doors: [-0.99] },
  gazelle: { van: true, length: 5.62, width: 1.99, height: 2.57, floor: 0.54, doors: [-0.28] },
  ruta: { van: true, length: 6.75, width: 2.13, height: 2.91, floor: 0.62, doors: [-0.87] },
  bogdan: { length: 7.43, width: 2.34, height: 2.91, floor: 0.61, doors: [-2.76, 2.85] },
  city: { length: 10.5, width: 2.5, height: 3.05, floor: 0.42, doors: [-3.9, 0.6] },
  intercity: { length: 11.2, width: 2.5, height: 3.25, floor: 0.8, doors: [-4.2] },
};
export const DOOR_WIDTH_M = 1.2;
export const routeBusModel = (kind: BusKind): string => `route-bus-${kind}`;
export const BUS_KINDS = Object.keys(SHAPES) as BusKind[];
const byModel = new Map(BUS_KINDS.map(kind => [routeBusModel(kind), kind]));
export const routeBusKind = (model?: string): BusKind | null =>
  model ? (byModel.get(model) ?? null) : null;

export const DRIVER_X_M = -0.697;
export const SEAT_FROM_NOSE_M = 1.162;
const DRIVER_HIP_M = 0.626;
export function cabOffset(shape: BusShape) {
  return shape.van ? { x: 0.177, y: -0.156, z: 0.518 } : { x: 0, y: 0, z: 0 };
}
export function driverSeat(kind: BusKind) {
  const shape = SHAPES[kind];
  const offset = cabOffset(shape);
  return {
    x: DRIVER_X_M + offset.x,
    y: shape.floor + DRIVER_HIP_M + offset.y,
    z: -shape.length / 2 + SEAT_FROM_NOSE_M + offset.z,
  };
}

export interface Place {
  readonly x: number;
  readonly z: number;
  readonly seated: boolean;
  /** Height of this place's floor, including the platform over the wheels, m. */
  readonly floor: number;
}

export const CUSHION_M = 0.452;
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
  const small = SHAPES[kind].width < 2.4;
  for (const x of small ? [-0.66, 0.66, -0.23] : [-SIDE_X, SIDE_X, -AISLE_X, AISLE_X])
    for (const z of rows) if (free(x, z)) places.push({ x, z, seated: true, floor: height(z) });
  for (const z of small ? rows : [-2.6, -1.2, 0.6, 2.2])
    places.push({ x: small ? 0.21 : 0, z, seated: false, floor });
  return places;
}

// The seating charts are fixed. Boarding, camera and network ticks can share them.
const charts = new Map(BUS_KINDS.map(kind => [kind, layout(kind)]));
export function placesOf(kind: BusKind): readonly Place[] {
  return charts.get(kind)!;
}
