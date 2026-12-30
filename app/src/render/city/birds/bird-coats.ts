// The colours of the birds: four coats for each kind. A coat lists them in the order of `ROLE`.
import type { BirdKind } from '../../../nature/birds/bird';

type Rgb = readonly [number, number, number];
const YELLOW: Rgb = [0.5, 0.3, 0.06];
const RED: Rgb = [0.55, 0.03, 0.025];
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
const hen = (body: Rgb, wing: Rgb, neck: Rgb, tail: Rgb): Rgb[] => [
  body,
  wing,
  neck,
  tail,
  YELLOW,
  YELLOW,
  RED,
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
  hen: [
    hen([0.4, 0.15, 0.04], [0.32, 0.11, 0.03], [0.46, 0.2, 0.06], [0.12, 0.05, 0.025]),
    hen([0.72, 0.7, 0.64], [0.66, 0.64, 0.58], [0.74, 0.72, 0.66], [0.68, 0.66, 0.6]),
    hen([0.035, 0.035, 0.04], [0.025, 0.035, 0.035], [0.09, 0.06, 0.03], [0.02, 0.025, 0.025]),
    hen([0.3, 0.28, 0.25], [0.2, 0.19, 0.17], [0.55, 0.52, 0.46], [0.09, 0.085, 0.08]),
  ],
  cock: [
    hen([0.17, 0.045, 0.015], [0.3, 0.07, 0.02], [0.6, 0.27, 0.05], [0.015, 0.05, 0.035]),
    hen([0.7, 0.68, 0.62], [0.62, 0.6, 0.55], [0.74, 0.7, 0.6], [0.6, 0.58, 0.54]),
    hen([0.025, 0.028, 0.03], [0.05, 0.03, 0.02], [0.5, 0.2, 0.04], [0.012, 0.04, 0.035]),
    hen([0.26, 0.24, 0.21], [0.2, 0.18, 0.16], [0.58, 0.5, 0.34], [0.03, 0.045, 0.04]),
  ],
};
