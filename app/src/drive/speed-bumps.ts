import type { NearProbe } from './city-collision';
import type { Gate } from '../traffic/road-rules';

export const ZEBRA_HALF_M = 2.1;
export const RAMP_M = 1.15;
export const RISE_M = 0.095;
const MAX_HALF_WIDTH_M = 5.5;
const KEEP_CLEAR_M = 10;
const SCHOOL_RISE_M = 0.09;

export interface Bump {
  x: number;
  z: number;
  hx: number;
  hz: number;
  half: number;
  reach: number;
  raised: boolean;
  active: boolean;
}

export function crossingTables(zebras: readonly Gate[], bumps: number[][]): Bump[] {
  return zebras
    .filter(
      g =>
        !g.signal &&
        g.half <= MAX_HALF_WIDTH_M &&
        !bumps.some(row => Math.hypot(row[0]! - g.x, row[1]! - g.z) < KEEP_CLEAR_M),
    )
    .map(g => ({ ...g, raised: true, active: false, reach: ZEBRA_HALF_M + RAMP_M }));
}

/** School bumps are already painted in the map. Only the raised crossings enter the surface index. */
export function createBumpRide(rows: number[][], tables: Bump[]) {
  const all = rows
    .map(([x, z, reach, half, angle]) => ({
      x: x!,
      z: z!,
      reach: reach!,
      half: half!,
      hx: Math.cos(angle!),
      hz: Math.sin(angle!),
      raised: false,
      active: true,
    }))
    .concat(tables);
  const ride = { hits: 0, contact: false, indexed: false, lift: 0, pitch: 0 };
  let previous = 0;
  return {
    reset() {
      previous = 0;
      ride.contact = false;
      ride.lift = ride.pitch = 0;
    },
    ride,
    step(x: number, z: number, yaw: number, base: number, near: NearProbe | null) {
      let mask = 0;
      let front = 0,
        rear = 0;
      ride.indexed = false;
      for (const b of all) {
        const dx = x - b.x,
          dz = z - b.z;
        if (
          !b.active ||
          Math.abs(dx) > b.half + b.reach + base ||
          Math.abs(dz) > b.half + b.reach + base
        )
          continue;
        if (near && !near(b.x, b.z)) continue;
        const along = dx * b.hx + dz * b.hz,
          across = dz * b.hx - dx * b.hz;
        const sx = (Math.sin(yaw) * base) / 2,
          sz = (Math.cos(yaw) * base) / 2;
        const axle = (sign: number) => {
          const u = Math.abs(along + sign * (sx * b.hx + sz * b.hz));
          const v = Math.abs(across + sign * (sz * b.hx - sx * b.hz));
          if (u >= b.reach || v > b.half) return 0;
          mask |= sign < 0 ? 1 : 2;
          ride.indexed ||= b.raised;
          return b.raised
            ? RISE_M * Math.min(1, (b.reach - u) / RAMP_M)
            : (SCHOOL_RISE_M * (1 + Math.cos((Math.PI * u) / b.reach))) / 2;
        };
        front = Math.max(front, axle(-1));
        rear = Math.max(rear, axle(1));
      }
      ride.hits = mask & ~previous;
      previous = mask;
      ride.contact = mask !== 0;
      ride.lift = (front + rear) / 2;
      ride.pitch = (rear - front) / base;
      return ride;
    },
  };
}
