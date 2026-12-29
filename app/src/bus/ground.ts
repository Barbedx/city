// The same axle positions place the bus on a road and cut openings in its side panels.
import { MAX_TILT_RAD } from '../drive/car-ground';
import type { BusShape } from './seats';
import type { BusStop } from './types';

type Height = (x: number, z: number) => number;
type Point = Pick<BusStop, 'x' | 'z' | 'yaw'>;

/** From each end to its axle, m. The passenger door is ahead of the front wheel. */
const FRONT_OVERHANG_M = 3.12;
const REAR_OVERHANG_M = 2.4;
export const BUS_TYRE_WIDTH_M = 0.32;
const WHEEL_INSET_M = 0.164;
/** Half the suspension travel, inside a 75 mm gap in the arch. */
const TRAVEL_M = 0.055;

export const busAxles = (length: number): readonly [number, number] => {
  if (length < 8) {
    const front = length > 7.4 ? 2.23 : 1.03;
    const base = length > 7.4 ? 3.86 : length > 7 ? 4.325 : length > 6 ? 3.75 : 2.9;
    return [front - length / 2, front + base - length / 2];
  }
  return [-length / 2 + FRONT_OVERHANG_M, length / 2 - REAR_OVERHANG_M];
};
export const halfTrack = (width: number) => width / 2 - WHEEL_INSET_M;

export interface BusSupport {
  y: number;
  /** Nose up and right side up, rad. */
  pitch: number;
  roll: number;
  /** One diagonal pair of wheels moves up, the other down, m. */
  twist: number;
}

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

/** Four road samples, also on bends where the ends of the body leave the centreline. */
export function busSupport(at: Point, shape: BusShape, height: Height): BusSupport {
  const { x, z, yaw } = at;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const road = (u: number, v: number) => height(x + u * c + v * s, z - u * s + v * c);
  const [front, back] = busAxles(shape.length);
  const w = halfTrack(shape.width);
  const fl = road(-w, front),
    fr = road(w, front),
    bl = road(-w, back),
    br = road(w, back);
  const rise = (fl + fr - bl - br) / 2;
  const pitch = clamp(Math.atan2(rise, back - front), MAX_TILT_RAD);
  const roll = clamp(Math.atan2(fr + br - fl - bl, 4 * w), MAX_TILT_RAD);
  // The axles sit at unequal distances from the middle.
  const y = (fl + fr + bl + br) / 4 + ((front + back) * Math.sin(pitch)) / 2;
  return { y, pitch, roll, twist: clamp((fl + br - fr - bl) / 4, TRAVEL_M) };
}

/** The passenger's local place on the tilting floor, in world metres. */
export function floorHeight(
  bus: Pick<BusSupport, 'y' | 'pitch' | 'roll'>,
  floor: number,
  x: number,
  z: number,
): number {
  return (
    bus.y +
    (floor * Math.cos(bus.roll) + x * Math.sin(bus.roll)) * Math.cos(bus.pitch) -
    z * Math.sin(bus.pitch)
  );
}

/** Footprint in metres from the stop sign. */
export const SHELTER = { x: 2, z: 3.2, width: 1.7, length: 3.6, top: 0.1 } as const;
const STEP_M = 0.035;

/** The slab stands level, one small step above its highest corner. */
export function stopHeight(at: Point & Pick<BusStop, 'shelter'>, height: Height): number {
  const { x, z, yaw } = at;
  if (!at.shelter) return height(x, z) - SHELTER.top;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const corner = (u: number, v: number) => height(x + u * c + v * s, z - u * s + v * c);
  const left = SHELTER.x - SHELTER.width / 2,
    right = SHELTER.x + SHELTER.width / 2;
  const front = SHELTER.z - SHELTER.length / 2,
    back = SHELTER.z + SHELTER.length / 2;
  return (
    Math.max(corner(left, front), corner(right, front), corner(left, back), corner(right, back)) +
    STEP_M -
    SHELTER.top
  );
}
