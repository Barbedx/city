import type { Colour } from '../bus-parts';
import type { BusDetails } from '../bus-details';

export const paint = {
  field: [0.246, 0.294, 0.196],
  sun: [0.373, 0.409, 0.267],
  leaf: [0.18, 0.225, 0.147],
  forest: [0.123, 0.168, 0.124],
  umber: [0.236, 0.212, 0.158],
  straw: [0.583, 0.551, 0.366],
  rubber: [0.045, 0.047, 0.044],
  black: [0.019, 0.024, 0.026],
  steel: [0.185, 0.194, 0.181],
  edge: [0.386, 0.39, 0.357],
  lens: [0.095, 0.205, 0.246],
  glint: [0.42, 0.603, 0.665],
  lamp: [1.85, 1.32, 0.69],
  red: [0.89, 0.059, 0.039],
  blue: [0.03, 0.296, 0.81],
  yellow: [1, 0.778, 0.072],
  belly: [0.34, 0.39, 0.38],
} as const satisfies Record<string, Colour>;
export const sides = [-1, 1] as const;
export type Vec = readonly [number, number, number];

/** Short pixels of field paint crossing adjoining panels. Keep the pattern
 * deterministic so a distant vehicle can use the same paint on both sides. */
export function patches(
  b: BusDetails,
  side: number,
  x: number,
  y: number,
  z: number,
  scale: number,
) {
  for (const [u, v, w, h, c] of [
    [-3, 1, 3, 1, paint.straw],
    [-2, 0, 3, 1, paint.straw],
    [0, -1, 2, 1, paint.straw],
    [1, 1, 4, 1, paint.forest],
    [3, 0, 3, 1, paint.forest],
    [2, -1, 2, 1, paint.umber],
    [-4, -1, 2, 1, paint.leaf],
    [-5, 0, 2, 1, paint.leaf],
    [5, -1, 1, 1, paint.sun],
  ] as const)
    b.boxes.push([c, 0.009, h * scale, w * scale, side * x, y + v * scale, z + u * scale]);
}

export function marker(b: BusDetails, side: number, x: number, y: number, z: number, w: number) {
  for (const [c, sign] of [
    [paint.blue, 1],
    [paint.yellow, -1],
  ] as const)
    b.boxes.push([c, 0.018, w / 3, w, side * x, y + (sign * w) / 6, z]);
}
