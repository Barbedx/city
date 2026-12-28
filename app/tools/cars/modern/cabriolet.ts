// «Ворскла CC»: the game's own four-seat convertible with a hard roof that folds into the boot.
// No maker's car and no maker's badge: a short nose, a long boot deck, frameless side windows.
import { DARK, GREY, SEAM, SILVER, type Ink } from './art';
import { mirrored, mirrors, type P2, type Quad } from './details';
import { tub } from './fold';
import { profileOf } from './loft';
import { AMBER, BLACK, BODY, CHROME, HEADLAMP, lacquer, PLASTIC, TAILLAMP, TINT } from './soup';
import type { Design, Kit } from './types';

const HEADLIGHT: Quad = [
  [0.44, 0.6],
  [0.79, 0.655],
  [0.8, 0.765],
  [0.56, 0.7],
];
const TAILLIGHT: Quad = [
  [0.4, 0.775],
  [0.66, 0.77],
  [0.66, 0.868],
  [0.46, 0.862],
];
/** Red glass and its dark frame, painted alike on the tail and the flank: they meet at the corner. */
const LENS: Ink = [150, 16, 24];
const FRAME: Ink = [20, 22, 26];
const reflector = lacquer(0.24, 0.29, 0.34);

/** A quad shrunk towards its middle. */
function within(corners: Quad, share: number): Quad {
  const mid = [0, 1].map(i => corners.reduce((sum, p) => sum + p[i]!, 0) / 4);
  return corners.map((p): P2 => [
    mid[0]! + (p[0] - mid[0]!) * share,
    mid[1]! + (p[1] - mid[1]!) * share,
  ]) as unknown as Quad;
}

function nose({ front, lamp, both, patch, soup }: Kit): void {
  // A wide low mouth, a slim slot above it and a drop of the river for a badge.
  front.poly(
    [
      [-0.5, 0.25],
      [0.5, 0.25],
      [0.58, 0.47],
      [-0.58, 0.47],
    ],
    DARK,
  );
  for (const y of [0.3, 0.35, 0.4, 0.45])
    front.line(
      [
        [-0.52, y],
        [0.52, y],
      ],
      0.009,
      GREY,
    );
  front.poly(
    [
      [-0.4, 0.595],
      [0.4, 0.595],
      [0.43, 0.635],
      [-0.43, 0.635],
    ],
    DARK,
  );
  patch(
    'front',
    [
      [-0.4, 0.61],
      [0.4, 0.61],
      [0.4, 0.622],
      [-0.4, 0.622],
    ],
    CHROME,
    0.012,
  );
  front.ellipse(0, 0.69, 0.042, 0.03, SILVER);
  front.ellipse(0, 0.69, 0.03, 0.019, [38, 92, 128]);
  both(
    front,
    [
      [0.63, 0.29],
      [0.77, 0.33],
      [0.77, 0.45],
      [0.67, 0.44],
    ],
    DARK,
  );
  lamp('front', HEADLIGHT, reflector);
  for (const corners of [within(HEADLIGHT, 0.62), mirrored(within(HEADLIGHT, 0.62))])
    patch('front', corners, HEADLAMP, 0.012);
  lamp(
    'front',
    [
      [0.67, 0.35],
      [0.74, 0.37],
      [0.74, 0.42],
      [0.68, 0.41],
    ],
    AMBER,
    0.008,
  );
  soup.box([0, 0.215, -2.06], [1.2, 0.02, 0.1], PLASTIC);
}

function tail({ rear, both, patch, soup }: Kit): void {
  for (const [grow, ink] of [
    [0.02, FRAME],
    [0, LENS],
  ] as const)
    both(
      rear,
      [
        [0.4 - grow, 0.775 - grow],
        [1, 0.765 - grow],
        [1, 0.875 + grow],
        [0.46 - grow, 0.862 + grow],
      ],
      ink,
    );
  for (const corners of [within(TAILLIGHT, 0.7), mirrored(within(TAILLIGHT, 0.7))])
    patch('rear', corners, TAILLAMP, 0.012);
  rear.ellipse(0, 0.86, 0.042, 0.03, SILVER);
  rear.ellipse(0, 0.86, 0.03, 0.019, [38, 92, 128]);
  // Seam of the lid between the lamps, the bumper, the dark lip with two pipes.
  rear.line(
    [
      [-0.6, 0.93],
      [-0.4, 0.74],
      [-0.36, 0.56],
      [0.36, 0.56],
      [0.4, 0.74],
      [0.6, 0.93],
    ],
    0.01,
    SEAM,
  );
  rear.line(
    [
      [-0.8, 0.545],
      [0.8, 0.545],
    ],
    0.009,
    SEAM,
  );
  rear.poly(
    [
      [-0.62, 0.2],
      [0.62, 0.2],
      [0.54, 0.34],
      [-0.54, 0.34],
    ],
    DARK,
  );
  patch(
    'rear',
    [
      [-0.3, 0.8],
      [0.3, 0.8],
      [0.3, 0.813],
      [-0.3, 0.813],
    ],
    CHROME,
    0.012,
  );
  for (const x of [-0.5, 0.5]) soup.drum([x, 0.28, 2.1], 0.036, 0.1, 1, CHROME, BLACK, 16, 0);
}

function flank({ side, soup, shape }: Kit): void {
  const p = profileOf(shape);
  // One long door, a crease that climbs to the tail lamp, a dark sill.
  side.line(
    [
      [1.27, 0.96],
      [1.36, 0.3],
      [2.5, 0.3],
      [2.55, 0.62],
      [2.46, 0.98],
    ],
    0.011,
    SEAM,
  );
  for (const [shift, ink] of [
    [0, [255, 255, 255, 0.22]],
    [-0.014, [0, 0, 0, 0.32]],
  ] as const)
    side.line(
      [
        [0.42, 0.7 + shift],
        [2.3, 0.77 + shift],
        [4.1, 0.86 + shift],
      ],
      0.012,
      ink,
    );
  side.rect(1.25, 2.95, 0.17, 0.27, [30, 32, 36, 0.8]);
  for (const [grow, ink] of [
    [0.02, FRAME],
    [0, LENS],
  ] as const)
    side.poly(
      [
        [4 - grow, 0.785 - grow],
        [4.36, 0.765 - grow],
        [4.36, 0.875 + grow],
        [4.06 - grow, 0.865 + grow],
      ],
      ink,
    );
  side.poly(
    [
      [0, 0.62],
      [0.2, 0.645],
      [0.36, 0.755],
      [0, 0.7],
    ],
    [176, 186, 196],
  );
  for (const sign of [-1, 1]) {
    const [d, y] = [2.32, 0.87];
    const z = d - shape.length / 2;
    const x = p.half(d);
    soup.box([sign * (x - 0.013), y - 0.008, z], [0.023, 0.034, 0.18], BLACK);
    soup.box([sign * (x + 0.001), y + 0.004, z], [0.019, 0.022, 0.165], CHROME);
  }
}

/** 4.36 × 1.77 × 1.44 m on a 2.52 m wheelbase. */
export const CABRIOLET: Design = {
  name: 'Ворскла CC',
  kind: 'hatchback',
  role: 'car',
  weight: 1,
  paint: [196, 30, 44],
  plates: { front: 0.53, rear: 0.67 },
  shape: {
    length: 4.36,
    half: [
      [0, 0.7],
      [0.12, 0.8],
      [0.42, 0.865],
      [1, 0.885],
      [3.4, 0.885],
      [4.05, 0.85],
      [4.36, 0.75],
    ],
    belt: [
      [0, 0.69],
      [0.16, 0.765],
      [0.65, 0.89],
      [1.14, 0.965],
      [2.3, 0.98],
      [3.12, 0.998],
      [3.52, 1.015],
      [4.1, 1.01],
      [4.36, 0.965],
    ],
    floor: [
      [0, 0.24],
      [0.3, 0.17],
      [4.05, 0.18],
      [4.36, 0.34],
    ],
    roof: [
      [1.14, 0.97],
      [1.55, 1.203],
      [1.9, 1.352],
      [2.2, 1.402],
      [2.52, 1.414],
      [2.86, 1.366],
      [3.2, 1.215],
      [3.52, 1.02],
    ],
    screen: [1.14, 1.9, 2.86, 3.52],
    windows: [
      [1.38, 2.44],
      [2.47, 3.12],
    ],
    tumble: 0.14,
    axles: [0.86, 3.38],
    wheel: { radius: 0.318, width: 0.215, track: 0.77 },
    nose: {
      rake: [
        [0.2, 0.06],
        [0.38, 0],
        [0.55, 0.03],
        [0.7, 0.12],
      ],
      bulge: 0.17,
    },
    tail: {
      rake: [
        [0.3, 0.05],
        [0.55, 0],
        [0.8, 0.03],
        [0.97, 0.09],
      ],
      bulge: 0.12,
    },
    sideGlass: TINT,
    fold: { header: 1.945, split: 2.52, shelf: 3.24, tail: 4.2 },
  },
  dress(kit) {
    const { soup, shape } = kit;
    tub(soup, profileOf(shape), shape.fold!);
    nose(kit);
    tail(kit);
    flank(kit);
    mirrors(soup, shape, 1.42, 1.03, 0.84, BODY);
  },
};
