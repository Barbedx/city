// The garages: a painted bay beside a road where a stopped car gets its suspension repaired. All of
// them lie on paved ground of the built map, off the carriageways. Pure.

export const GARAGE_NAME = 'СТО «Тихий хід»';

export interface Garage {
  /** Middle of the bay, m. */
  x: number;
  z: number;
  /** The way a car drives in. */
  yaw: number;
  /** Top of the level concrete equipment pad above the sloping verge, world metres. */
  padY: number;
  street: string;
}

export const GARAGES: readonly Garage[] = [
  { x: 1112, z: 140, yaw: -1.288, padY: 20.54, street: 'вулиця Перемоги' },
  { x: 281, z: 1274, yaw: -0.763, padY: 20.67, street: 'провулок Лебедєвої' },
  { x: 3876.2, z: 582.9, yaw: 0.822, padY: 22.57, street: 'східний виїзд' },
];

export const BAY = { length: 7, width: 3.6 } as const;

/** Level platform relative to the bay, metres. The right verge can drop away sharply. */
export const TOOL_PAD = {
  width: 1.9,
  height: 1.05,
  depth: 7.4,
  back: 0.29,
  aside: BAY.width / 2 + 1.1,
} as const;

/** The garage in whose bay the middle of a car stands. */
export function garageAt(x: number, z: number): Garage | null {
  for (const garage of GARAGES) {
    const dx = x - garage.x;
    const dz = z - garage.z;
    const sin = Math.sin(garage.yaw);
    const cos = Math.cos(garage.yaw);
    const along = Math.abs(dx * sin + dz * cos);
    const across = Math.abs(dx * cos - dz * sin);
    if (along < BAY.length / 2 && across < BAY.width / 2) return garage;
  }
  return null;
}
