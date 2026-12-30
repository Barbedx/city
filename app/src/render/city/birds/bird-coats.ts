// The colours of the birds: four coats for each kind. A coat lists them in the order of `ROLE`.
import type { BirdKind } from '../../../nature/birds/bird';

type Rgb = readonly [number, number, number];
const PINK: Rgb = [0.42, 0.13, 0.1];
const BLACK: Rgb = [0.01, 0.01, 0.01];
const HORN: Rgb = [0.1, 0.09, 0.085];

const pigeon = (body: Rgb, wing: Rgb, neck: Rgb, tail: Rgb): Rgb[] => [
  body,
  wing,
  neck,
  tail,
  HORN,
  PINK,
  [0.4, 0.4, 0.4],
  BLACK,
];
/** Linear colours by kind and coat. */
export const COATS: Readonly<Record<BirdKind, readonly Rgb[][]>> = {
  pigeon: [
    pigeon([0.2, 0.23, 0.28], [0.29, 0.32, 0.37], [0.05, 0.13, 0.11], [0.09, 0.1, 0.13]),
    pigeon([0.16, 0.18, 0.22], [0.21, 0.23, 0.27], [0.1, 0.06, 0.13], [0.06, 0.07, 0.09]),
    pigeon([0.62, 0.6, 0.57], [0.52, 0.5, 0.48], [0.6, 0.58, 0.55], [0.55, 0.53, 0.5]),
    pigeon([0.07, 0.075, 0.09], [0.09, 0.1, 0.12], [0.04, 0.1, 0.08], [0.04, 0.045, 0.05]),
  ],
};
