// Where the flocks live.
import type { Spot } from './bird';

export interface Square {
  x: number;
  z: number;
  /** The flock circles here, clear of the houses, m. */
  ring: number;
  /** Where it feeds. */
  spots: readonly (Spot & { radius: number })[];
}

/** Успенська площа: the round lawn in the middle, and the lawns and paths beside the road. */
export const USPENSKA: Square = {
  x: 552,
  z: 339,
  ring: 27,
  spots: [
    { x: 500, z: 331, radius: 5 },
    { x: 552.5, z: 339, radius: 8 },
    { x: 534, z: 270, radius: 5 },
    { x: 560, z: 394, radius: 5 },
  ],
};
