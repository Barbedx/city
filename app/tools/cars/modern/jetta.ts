// Volkswagen Jetta 2017 US. Profile and trim follow the Volkswagen of America order guide.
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
  plates: { front: 0.42, rear: 0.83, frontDepth: 0.008 },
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
      [0, 0.73],
      [0.17, 0.79],
      [0.7, 0.92],
      [1.35, 0.995],
      [2.4, 1.035],
      [3.59, 1.066],
      [4.05, 1.085],
      [4.643, 1.05],
    ],
    floor: [
      [0, 0.26],
      [0.3, 0.19],
      [4.3, 0.2],
      [4.643, 0.38],
    ],
    roof: [
      [1.3, 1.004],
      [1.76, 1.27],
      [2.1, 1.407],
      [2.65, 1.428],
      [3.18, 1.414],
      [3.52, 1.31],
      [4.07, 1.085],
    ],
    screen: [1.3, 2.12, 3.19, 4.07],
    windows: [
      [1.45, 2.43],
      [2.59, 3.58],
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
    mirrors(soup, shape, 1.55, 1.055, 0.85, BODY);
    soup.box([0, 1.455, 0.85], [0.04, 0.05, 0.16], BLACK);
  },
};
