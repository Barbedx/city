// Original meshes for the second-generation Renault Duster and 2017 Corolla E170 facelift.
import { DARK, GREY, SEAM, SILVER, type Canvas, type Ink } from './art';
import { mirrors, type P2 } from './details';
import { BLACK, BODY, HEADLAMP, TAILLAMP, TINT } from './soup';
import type { Design, Kit } from './types';

const WHITE = [242, 244, 248] as const;
const NAVY: Ink = [15, 44, 101];
const BLUE: Ink = [25, 70, 147];
const YELLOW: Ink = [244, 207, 45];

const LETTERS: readonly (readonly P2[])[] = [
  [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
  ],
  [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ],
  [
    [0, 0],
    [0.27, 0.25],
    [0.35, 1],
    [1, 1],
    [1, 0],
  ],
  [
    [0.5, 0],
    [0.5, 1],
  ],
  [
    [0, 1],
    [0, 0],
    [0.8, 0],
    [0.8, 1],
    [0.8, 0],
    [1, 0],
    [1, -0.22],
  ],
  [
    [0.5, 0],
    [0.5, 1],
  ],
  [
    [0, 0],
    [0.55, 0.48],
    [1, 0.48],
    [0, 0.48],
    [0, 1],
    [1, 1],
    [1, 0],
  ],
];

function policeText(canvas: Canvas, start: number, y: number, height: number): void {
  const cell = height * 0.72;
  const direction = Math.sign(canvas.right - canvas.left);
  LETTERS.forEach((glyph, i) => {
    canvas.line(
      glyph.map(([x, v]) => [start + direction * (i * 1.35 + x) * cell, y + v * height]),
      height * 0.14,
      NAVY,
    );
  });
}

function livery({ side, oppositeSide, front, rear, shape }: Kit, band: number): void {
  const length = shape.length;
  for (const flank of [side, oppositeSide]) {
    const across = [
      [0.46, band],
      [length - 1.05, band],
      [length - 0.56, band + 0.29],
    ] as const;
    flank.line(
      across.map(([d, y]) => [d, y + 0.112]),
      0.065,
      YELLOW,
    );
    flank.line(across, 0.137, BLUE);
    policeText(flank, flank === side ? 1.59 : 2.82, band + 0.18, 0.12);
  }
  policeText(front, 0.46, band + 0.13, 0.115);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.132;
    rear.line(
      [
        [x - 0.12, 0.49],
        [x, 0.63],
      ],
      0.062,
      BLUE,
    );
    rear.line(
      [
        [x - 0.063, 0.49],
        [x + 0.057, 0.63],
      ],
      0.035,
      YELLOW,
    );
  }
}

function doors(
  { side, oppositeSide }: Kit,
  front: number,
  pillar: number,
  rear: number,
  low: number,
  belt: number,
): void {
  for (const flank of [side, oppositeSide]) {
    flank.line(
      [
        [front, belt],
        [front - 0.1, low],
        [pillar, low],
        [pillar, belt],
      ],
      0.012,
      SEAM,
    );
    flank.line(
      [
        [pillar, low],
        [rear - 0.3, low],
        [rear, low + 0.47],
        [rear, belt],
      ],
      0.012,
      SEAM,
    );
    for (const d of [pillar - 0.28, rear - 0.23])
      flank.rect(d, d + 0.14, belt - 0.16, belt - 0.137, GREY);
  }
}

export const DUSTER: Design = {
  name: 'Renault Duster II — поліція',
  hoodArtwork: true,
  kind: 'hatchback',
  role: 'police',
  paint: WHITE,
  plates: { front: 0.47, rear: 0.81 },
  shape: {
    length: 4.341,
    half: [
      [0, 0.76],
      [0.28, 0.855],
      [0.9, 0.902],
      [2.62, 0.891],
      [3.5, 0.902],
      [4.17, 0.871],
      [4.341, 0.79],
    ],
    belt: [
      [0, 0.91],
      [0.36, 0.98],
      [1.41, 1.09],
      [2.75, 1.125],
      [3.88, 1.18],
      [4.341, 1.145],
    ],
    floor: [
      [0, 0.33],
      [0.78, 0.28],
      [3.54, 0.29],
      [4.341, 0.38],
    ],
    roof: [
      [1.32, 1.08],
      [1.75, 1.59],
      [2.02, 1.665],
      [3.32, 1.67],
      [3.83, 1.59],
      [4.29, 1.15],
    ],
    screen: [1.32, 1.93, 3.84, 4.27],
    windows: [
      [1.62, 2.46],
      [2.53, 3.32],
      [3.38, 3.97],
    ],
    tumble: 0.14,
    axles: [0.84, 3.513],
    wheel: { radius: 0.345, width: 0.215, track: 0.775 },
    nose: {
      rake: [
        [0.28, 0.07],
        [0.49, 0],
        [0.79, 0.025],
        [0.91, 0.08],
      ],
      bulge: 0.095,
    },
    tail: {
      rake: [
        [0.35, 0.1],
        [0.54, 0],
        [0.94, 0.02],
        [1.16, 0.035],
      ],
      bulge: 0.094,
    },
    sideGlass: TINT,
  },
  dress(kit) {
    const { front, rear, side, oppositeSide, soup, shape, lamp, both } = kit;
    // The Renault Ukraine fleet photos show the blue panel and yellow stripes.
    const { hood } = kit;
    if (hood) {
      const cowl = shape.screen[0];
      hood.poly(
        [
          [-0.47, cowl],
          [0.47, cowl],
          [0.39, 0.62],
          [-0.39, 0.62],
        ],
        BLUE,
      );
      for (const sign of [-1, 1])
        hood.line(
          [
            [sign * 0.48, 0.17],
            [sign * 0.55, cowl],
          ],
          0.039,
          YELLOW,
        );
      const star: P2[] = Array.from({ length: 16 }, (_, i): P2 => {
        const angle = (i * Math.PI) / 8;
        const radius = i % 2 ? 0.062 : 0.109;
        return [Math.cos(angle) * radius, 0.78 + Math.sin(angle) * radius];
      });
      hood.poly(star, WHITE);
      policeText(hood, 0.37, 0.42, 0.116);
    }
    for (const flank of [side, oppositeSide]) {
      flank.rect(0, shape.length, 0.19, 0.42, GREY);
      for (const d of shape.axles) {
        const arc = Array.from({ length: 21 }, (_, i): P2 => {
          const a = (Math.PI * i) / 20;
          return [d + 0.408 * Math.cos(a), 0.323 + 0.408 * Math.sin(a)];
        });
        flank.line(arc, 0.082, GREY);
      }
    }
    doors(kit, 1.48, 2.49, 3.53, 0.42, 1.1);
    front.rect(-0.8, 0.8, 0.32, 0.59, GREY);
    front.rect(-0.52, 0.52, 0.68, 0.858, DARK);
    for (const y of [0.712, 0.758, 0.811])
      front.line(
        [
          [-0.51, y],
          [0.51, y],
        ],
        0.023,
        SILVER,
      );
    front.poly(
      [
        [0, 0.873],
        [0.068, 0.777],
        [0, 0.68],
        [-0.068, 0.777],
      ],
      SILVER,
    );
    front.poly(
      [
        [0, 0.829],
        [0.031, 0.777],
        [0, 0.726],
        [-0.031, 0.777],
      ],
      DARK,
    );
    lamp(
      'front',
      [
        [0.48, 0.71],
        [0.76, 0.72],
        [0.79, 0.875],
        [0.48, 0.855],
      ],
      HEADLAMP,
    );
    both(
      front,
      [
        [0.49, 0.41],
        [0.69, 0.41],
        [0.74, 0.52],
        [0.47, 0.53],
      ],
      DARK,
    );
    rear.rect(-0.82, 0.82, 0.3, 0.51, GREY);
    lamp(
      'rear',
      [
        [0.55, 0.81],
        [0.77, 0.81],
        [0.77, 1.035],
        [0.55, 1.035],
      ],
      TAILLAMP,
    );
    both(
      rear,
      [
        [0.61, 0.875],
        [0.71, 0.875],
        [0.71, 0.975],
        [0.61, 0.975],
      ],
      [141, 24, 24],
    );
    mirrors(soup, shape, 1.66, 1.13, 0.86, BLACK);
    for (const x of [-0.53, 0.53]) soup.box([x, 1.682, 0.33], [0.048, 0.047, 1.55], BLACK);
    livery(kit, 0.59);
  },
};

export const COROLLA: Design = {
  name: 'Toyota Corolla 2017 — поліція',
  kind: 'sedan',
  role: 'police',
  paint: WHITE,
  plates: { front: 0.37, rear: 0.83 },
  shape: {
    length: 4.62,
    half: [
      [0, 0.745],
      [0.31, 0.845],
      [0.95, 0.883],
      [2.92, 0.879],
      [4.01, 0.884],
      [4.62, 0.759],
    ],
    belt: [
      [0, 0.67],
      [0.29, 0.743],
      [1.39, 0.895],
      [2.67, 0.973],
      [3.8, 1.012],
      [4.62, 1.012],
    ],
    floor: [
      [0, 0.25],
      [0.53, 0.195],
      [3.8, 0.202],
      [4.62, 0.316],
    ],
    roof: [
      [1.29, 0.88],
      [1.86, 1.286],
      [2.28, 1.442],
      [2.73, 1.458],
      [3.14, 1.393],
      [3.47, 1.232],
      [3.93, 1.02],
    ],
    screen: [1.29, 2.2, 3.12, 3.92],
    windows: [
      [1.71, 2.58],
      [2.65, 3.55],
    ],
    tumble: 0.166,
    axles: [0.92, 3.62],
    wheel: { radius: 0.316, width: 0.205, track: 0.757 },
    nose: {
      rake: [
        [0.21, 0.07],
        [0.36, 0],
        [0.55, 0.025],
        [0.69, 0.12],
      ],
      bulge: 0.132,
    },
    tail: {
      rake: [
        [0.3, 0.065],
        [0.48, 0],
        [0.85, 0.03],
        [1.01, 0.08],
      ],
      bulge: 0.122,
    },
    sideGlass: TINT,
  },
  dress(kit) {
    const { front, rear, soup, shape, lamp, both } = kit;
    doors(kit, 1.57, 2.61, 3.66, 0.31, 0.94);
    front.poly(
      [
        [-0.63, 0.24],
        [0.63, 0.24],
        [0.48, 0.48],
        [-0.48, 0.48],
      ],
      DARK,
    );
    for (const y of [0.266, 0.307, 0.348, 0.395, 0.442])
      front.line(
        [
          [-0.5, y],
          [0.5, y],
        ],
        0.016,
        GREY,
      );
    front.poly(
      [
        [-0.48, 0.566],
        [0, 0.523],
        [0.48, 0.566],
        [0.48, 0.634],
        [0, 0.59],
        [-0.48, 0.634],
      ],
      DARK,
    );
    front.line(
      [
        [-0.56, 0.635],
        [0, 0.574],
        [0.56, 0.635],
      ],
      0.022,
      SILVER,
    );
    front.ellipse(0, 0.596, 0.074, 0.048, SILVER);
    front.ellipse(0, 0.596, 0.056, 0.032, DARK);
    front.ellipse(0, 0.596, 0.022, 0.036, SILVER);
    // Facelift Corolla: narrow swept chrome edge linking the lamps, visible
    // on the Toyota Europe civilian reference for this same body.
    for (const sign of [-1, 1])
      front.line(
        [
          [sign * 0.3, 0.608],
          [sign * 0.55, 0.667],
          [sign * 0.74, 0.715],
        ],
        0.013,
        SILVER,
      );
    lamp(
      'front',
      [
        [0.43, 0.548],
        [0.77, 0.611],
        [0.78, 0.718],
        [0.43, 0.624],
      ],
      HEADLAMP,
    );
    both(
      front,
      [
        [0.62, 0.31],
        [0.78, 0.35],
        [0.78, 0.43],
        [0.59, 0.41],
      ],
      GREY,
    );
    lamp(
      'rear',
      [
        [0.32, 0.851],
        [0.75, 0.817],
        [0.77, 0.99],
        [0.35, 0.944],
      ],
      TAILLAMP,
    );
    lamp(
      'rear',
      [
        [0.36, 0.88],
        [0.73, 0.86],
        [0.73, 0.894],
        [0.36, 0.913],
      ],
      HEADLAMP,
      0,
    );
    rear.line(
      [
        [-0.37, 0.934],
        [0.37, 0.934],
      ],
      0.022,
      SILVER,
    );
    mirrors(soup, shape, 1.72, 0.99, 0.85, BODY);
    livery(kit, 0.59);
  },
};
