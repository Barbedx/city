// Draw the grille, bezels and reflectors on the same curved section as the
// panel below them. Widths are fractions of half the body, heights in metres.
import type { BusDetails } from './bus-details';
import type { Colour } from './bus-parts';

export type Section = readonly [x: number, low: number, high: number];
type Point = readonly [number, number, number];
const FORWARD: Point = [0, 0, -1];
const DARK: Colour = [0.027, 0.035, 0.048];
const CHROME: Colour = [0.72, 0.79, 0.84];
const GLASS: Colour = [0.28, 0.41, 0.51];

export function frontSkin(
  b: BusDetails,
  sign: number,
  half: number,
  depth: (u: number, y: number) => number,
) {
  const point = (u: number, y: number, lift = 0): Point => [sign * half * u, y, depth(u, y) - lift];
  function strip(colour: Colour, lift: number, stations: readonly Section[]) {
    for (let i = 1; i < stations.length; i++) {
      const [a, lo, hi] = stations[i - 1]!,
        [z, low, high] = stations[i]!;
      // A tall trim piece can cross both folds of a bumper. Subdivide it
      // vertically so its middle does not disappear behind the apron.
      const n = lift === 0 ? 1 : Math.ceil(Math.max(hi - lo, high - low) / 0.066);
      for (let k = 0; k < n; k++) {
        const v = (u: number, y: number, h: number, j: number) =>
          point(u, y + ((h - y) * j) / n, lift);
        b.panel(
          colour,
          v(a, lo, hi, k),
          v(z, low, high, k),
          v(z, low, high, k + 1),
          v(a, lo, hi, k + 1),
          FORWARD,
        );
      }
    }
  }
  function grille(colour: Colour, lift: number, rows: readonly (readonly [number, number])[]) {
    for (let i = 1; i < rows.length; i++) {
      const [a, y] = rows[i - 1]!,
        [w, h] = rows[i]!;
      for (let j = 0; j < 5; j++) {
        const u = j / 5,
          v = (j + 1) / 5;
        b.panel(
          colour,
          point(a * u, y, lift),
          point(a * v, y, lift),
          point(w * v, h, lift),
          point(w * u, h, lift),
          FORWARD,
        );
      }
    }
  }
  function lens(x: number, y: number, r: number, lit: Colour, lift = 0.029) {
    const at = (i: number, k: number, h: number) => {
      const a = (i * Math.PI) / 7;
      return point(x + (Math.cos(a) * k * r) / half, y + Math.sin(a) * k * r, lift + h);
    };
    const rings = [
      [1, 0, DARK],
      [0.92, 0.003, CHROME],
      [0.77, 0.005, GLASS],
      [0.58, 0.002, DARK],
      [0.43, 0.007, lit],
      [0, 0.012, lit],
    ] as const;
    for (let j = 1; j < rings.length; j++) {
      const [a, h] = rings[j - 1]!,
        [w, d, paint] = rings[j]!;
      for (let i = 0; i < 14; i++)
        b.panel(paint, at(i, a, h), at(i + 1, a, h), at(i + 1, w, d), at(i, w, d), FORWARD);
    }
  }
  return { point, strip, grille, lens };
}
