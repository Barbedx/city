// Volkswagen Jetta sedan, US market, 2015–2018 facelift.
import { jettaArt } from './jetta-art';
import { mirrors } from './details';
import { jettaDetails } from './jetta-details';
import { BLACK, BODY, TINT } from './soup';
import type { Design } from './types';

/** 4.64 × 1.78 × 1.45 m on a 2.65 m wheelbase. */
export const JETTA: Design = {
  name: 'Volkswagen Jetta 2017 US',
  kind: 'sedan',
  role: 'hero',
  paint: [238, 240, 243],
  ownPlate: 'ВМ 6114 ЕО',
  plates: { front: 0.42, rear: 0.83 },
  shape: {
    length: 4.643,
    half: [
      [0, 0.74],
      [0.12, 0.82],
      [0.45, 0.87],
      [1.1, 0.889],
      [3.6, 0.889],
      [4.35, 0.85],
      [4.643, 0.75],
    ],
    belt: [
      [0, 0.72],
      [0.15, 0.77],
      [0.7, 0.85],
      [1.35, 0.93],
      [2.4, 0.955],
      [3.95, 1.05],
      [4.643, 1.04],
    ],
    floor: [
      [0, 0.26],
      [0.3, 0.19],
      [4.3, 0.2],
      [4.643, 0.38],
    ],
    roof: [
      [1.35, 0.93],
      [1.8, 1.2],
      [2.2, 1.39],
      [2.7, 1.428],
      [3.15, 1.4],
      [3.55, 1.28],
      [4.0, 1.06],
    ],
    screen: [1.35, 2.2, 3.2, 3.98],
    windows: [
      [1.58, 2.55],
      [2.66, 3.56],
    ],
    tumble: 0.13,
    axles: [0.93, 3.581],
    wheel: { radius: 0.318, width: 0.205, track: 0.767 },
    nose: {
      rake: [
        [0.2, 0.06],
        [0.4, 0],
        [0.56, 0.02],
        [0.72, 0.09],
      ],
      bulge: 0.14,
    },
    tail: {
      rake: [
        [0.35, 0.06],
        [0.6, 0],
        [0.85, 0.03],
        [1.05, 0.09],
      ],
      bulge: 0.1,
    },
    sideGlass: TINT,
  },
  dress(kit) {
    const { soup, shape } = kit;
    jettaDetails(kit);
    jettaArt(kit);
    mirrors(soup, shape, 1.66, 0.99, 0.85, BODY);
    soup.box([0, 1.455, 0.85], [0.04, 0.05, 0.16], BLACK);
  },
};
