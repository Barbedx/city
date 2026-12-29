// The things of the work in the yard of the station (police/community-work.ts): litter with the
// dirt under it, the bag that hangs from the hand and grows, the bins and the arrow.
import { BINS } from '../police/litter';
import { ball, box, C, ring, tube, type Part, type Rgb } from './holiday-parts';

const DIRT: Rgb = [0.24, 0.18, 0.11];
const BAG: Rgb = [0.1, 0.32, 0.72];
const FLAT = Math.PI / 2;

/** The bag from the hand down, with so many pieces in it. */
const bag = (pieces: number): Part[] => {
  const wide = 0.16 + pieces * 0.07;
  const tall = 0.26 + pieces * 0.06;
  return [
    tube([0.12, 0.1, 0.05], [0, 0, 0], BAG),
    tube([0.05, 0.1, wide * 0.7], [0, -0.09, 0], BAG),
    ball([wide, tall, wide], [0, -0.1 - tall / 2, 0], BAG),
    ...(pieces
      ? [ball([wide * 0.6, tall * 0.5, wide * 0.6], [0.06, -tall * 0.75, 0.06], BAG)]
      : []),
  ];
};

const paint = (hex: string): Rgb => {
  const part = (from: number): number => parseInt(hex.slice(from, from + 2), 16) / 255;
  return [part(1), part(3), part(5)];
};
const bin = (hex: string): Part[] => {
  const colour = paint(hex);
  return [
    box([0.66, 0.95, 0.66], [0, 0.6, 0], colour),
    box([0.74, 0.08, 0.74], [0, 1.06, 0], C.dark),
    box([0.74, 0.06, 0.74], [0, 1.42, -0.42], colour, [FLAT - 0.25, 0, 0]),
    ...[-0.24, 0.24].map(x => tube([0.18, 0.08, 0.18], [x, 0.09, 0.24], C.black, [0, 0, FLAT])),
    box([0.36, 0.36, 0.02], [0, 0.66, 0.335], C.white),
    tube([0.24, 0.02, 0.24], [0, 0.66, 0.35], colour, [FLAT, 0, 0]),
  ];
};

const ROCK: Rgb = [0.46, 0.45, 0.43];
const PALE: Rgb = [0.55, 0.54, 0.51];
const DARK: Rgb = [0.37, 0.36, 0.35];
const CRACK: Rgb = [0.05, 0.05, 0.05];
/** After each blow another zigzag over the top and down the sides. */
const CRACKS: readonly Part[][] = [
  [
    box([0.05, 0.05, 0.5], [0.03, 0.83, 0.1], CRACK, [0, 0.35, 0]),
    box([0.05, 0.4, 0.05], [0.12, 0.62, 0.42], CRACK, [-0.25, 0, 0.3]),
  ],
  [
    box([0.5, 0.05, 0.05], [-0.12, 0.83, -0.05], CRACK, [0, 0.5, 0]),
    box([0.05, 0.45, 0.05], [-0.45, 0.55, 0.08], CRACK, [0, 0, -0.25]),
    box([0.05, 0.35, 0.05], [-0.06, 0.4, 0.48], CRACK, [-0.1, 0, -0.5]),
  ],
  [
    box([0.05, 0.05, 0.6], [0.16, 0.83, -0.12], CRACK, [0, -0.6, 0]),
    box([0.05, 0.5, 0.05], [0.47, 0.5, -0.05], CRACK, [0, 0, 0.2]),
    box([0.05, 0.5, 0.05], [0.05, 0.55, -0.46], CRACK, [0.2, 0, 0.35]),
  ],
];
/** A boulder after so many blows. */
const boulder = (blows: number): Part[] => [
  box([0.8, 0.8, 0.78], [0, 0.42, 0], ROCK, [0.12, 0.3, 0.08]),
  box([0.74, 0.66, 0.74], [0.02, 0.45, 0.02], PALE, [0.35, 0.95, 0.3]),
  box([0.5, 0.5, 0.5], [0.34, 0.2, 0.2], DARK, [0.4, 0.5, 0.5]),
  box([0.46, 0.4, 0.52], [-0.36, 0.18, -0.18], PALE, [0.3, 1.1, 0.6]),
  ...CRACKS.slice(0, blows).flat(),
];

export const WORK_SHAPES: Record<string, Part[]> = {
  ...Object.fromEntries([0, 1, 2, 3].map(blows => [`stone${blows}`, boulder(blows)])),
  gravel: Array.from({ length: 12 }, (_, i) => {
    const far = 0.12 + (i % 4) * 0.13;
    const size = 0.15 + (i % 3) * 0.05;
    const at = [Math.cos(i * 2.4) * far, 0.06, Math.sin(i * 2.4) * far] as const;
    return box([size, size * 0.8, size], at, i % 2 ? ROCK : PALE, [i, i * 2, i * 0.7]);
  }),
  chip: [box([0.2, 0.16, 0.18], [0, 0, 0], ROCK, [0.4, 0.3, 0.2])],
  // Held at the end of the handle.
  pick: [
    tube([0.05, 0.9, 0.06], [0, 0.36, 0], C.wood),
    box([0.08, 0.09, 0.4], [0, 0.8, 0], C.grey),
    box([0.06, 0.06, 0.24], [0, 0.77, 0.29], C.grey, [0.25, 0, 0]),
    box([0.06, 0.06, 0.24], [0, 0.77, -0.29], C.grey, [-0.25, 0, 0]),
  ],
  schedule: [
    box([0.42, 0.02, 0.56], [0, 0.05, 0], C.white, [0.08, 0, 0.06]),
    box([0.36, 0.02, 0.1], [0, 0.065, -0.18], C.blue, [0.08, 0, 0.06]),
    ...[-0.04, 0.06, 0.16].map(z =>
      box([0.32, 0.02, 0.03], [0, 0.065, z], C.grey, [0.08, 0, 0.06]),
    ),
  ],
  exam: [
    box([0.4, 0.02, 0.52], [0, 0.05, 0], C.white, [-0.06, 0, 0.08]),
    // The mark.
    box([0.16, 0.02, 0.04], [0, 0.07, -0.14], C.red),
    box([0.04, 0.02, 0.12], [0.06, 0.07, -0.08], C.red),
    box([0.16, 0.02, 0.04], [0, 0.07, -0.01], C.red),
    box([0.04, 0.02, 0.12], [-0.06, 0.07, 0.05], C.red),
    box([0.16, 0.02, 0.04], [0, 0.07, 0.12], C.red),
  ],
  battery: [
    tube([0.17, 0.26, 0.17], [0, 0.1, -0.06], C.black, [FLAT, 0, 0]),
    tube([0.172, 0.12, 0.172], [0, 0.1, 0.13], C.orange, [FLAT, 0, 0]),
    tube([0.07, 0.05, 0.07], [0, 0.1, 0.21], C.grey, [FLAT, 0, 0]),
  ],
  jar: [
    tube([0.26, 0.32, 0.26], [0, 0.18, 0], [0.68, 0.86, 0.78]),
    tube([0.2, 0.08, 0.24], [0, 0.38, 0], [0.8, 0.93, 0.88]),
    ...[-0.05, 0.06].map(x => ball([0.09, 0.22, 0.09], [x, 0.16, 0.1], C.green)),
  ],
  receipt: [
    box([0.16, 0.02, 0.4], [0, 0.04, 0], C.white),
    box([0.16, 0.02, 0.16], [0, 0.1, 0.25], C.white, [-0.9, 0, 0]),
    ...[-0.12, -0.04, 0.04, 0.12].map(z => box([0.12, 0.02, 0.02], [0, 0.05, z], C.black)),
  ],
  mirror: [
    box([0.46, 0.04, 0.6], [0, 0.04, 0], C.wood),
    box([0.38, 0.03, 0.24], [0, 0.07, -0.13], C.water, [0.05, 0.1, 0]),
    box([0.2, 0.03, 0.22], [-0.09, 0.07, 0.14], C.snow, [0, -0.3, 0.08]),
    box([0.16, 0.03, 0.2], [0.34, 0.04, 0.2], C.water, [0, 0.7, 0]),
  ],
  beet: [
    ball([0.3, 0.28, 0.3], [0, 0.15, 0], [0.5, 0.05, 0.25]),
    tube([0.06, 0.16, 0.01], [0, 0.06, 0.17], [0.5, 0.05, 0.25], [FLAT, 0, 0]),
    ...[-0.4, 0, 0.4].map(z => box([0.06, 0.3, 0.02], [-z * 0.2, 0.38, 0], C.green, [0, 0, z])),
  ],
  thermometer: [
    tube([0.07, 0.44, 0.07], [0, 0.06, 0], C.white, [FLAT, 0, 0]),
    tube([0.03, 0.3, 0.03], [0, 0.09, 0.04], C.red, [FLAT, 0, 0]),
    ball([0.12, 0.12, 0.12], [0, 0.06, 0.24], C.red),
  ],
  plate: [
    tube([0.5, 0.05, 0.3], [0, 0.05, 0], C.white),
    tube([0.3, 0.02, 0.3], [0, 0.08, 0], C.blue),
    box([0.03, 0.03, 0.5], [0.05, 0.085, 0], C.black, [0, 0.4, 0]),
    box([0.16, 0.03, 0.12], [0.34, 0.03, 0.14], C.white, [0, 0.5, 0]),
  ],
  lemonade: [
    tube([0.16, 0.32, 0.16], [0, 0.09, 0], [0.1, 0.42, 0.2], [FLAT, 0, 0]),
    tube([0.06, 0.18, 0.14], [0, 0.09, 0.24], [0.1, 0.42, 0.2], [FLAT, 0, 0]),
    box([0.1, 0.02, 0.16], [0, 0.175, 0], C.yellow),
  ],
  peel: [
    ...ring(4, (x, z, angle) =>
      box([0.28, 0.03, 0.1], [x * 0.15, 0.07, z * 0.15], C.yellow, [0, -angle, -0.35]),
    ),
    tube([0.04, 0.12, 0.09], [0, 0.16, 0], C.straw),
  ],
  bottle: [
    tube([0.16, 0.36, 0.16], [0, 0.09, 0], C.water, [FLAT, 0, 0]),
    tube([0.06, 0.12, 0.14], [0, 0.09, 0.24], C.water, [FLAT, 0, 0]),
    tube([0.08, 0.06, 0.08], [0, 0.09, 0.32], C.blue, [FLAT, 0, 0]),
  ],
  cup: [
    tube([0.22, 0.3, 0.15], [0, 0.11, 0], C.orange, [FLAT, 0, 0.8]),
    tube([0.24, 0.04, 0.24], [-0.11, 0.11, 0.11], C.white, [FLAT, 0, 0.8]),
  ],
  pizza: [
    box([0.56, 0.06, 0.56], [0, 0.04, 0], C.wood),
    box([0.56, 0.03, 0.56], [0, 0.28, -0.28], C.cream, [-FLAT + 0.35, 0, 0]),
    tube([0.44, 0.03, 0.44], [0, 0.08, 0], C.yellow),
    ...ring(3, (x, z) => tube([0.1, 0.02, 0.1], [x * 0.12, 0.1, z * 0.12], C.red)),
  ],
  apple: [
    ball([0.2, 0.12, 0.2], [0, 0.06, 0], C.red),
    tube([0.08, 0.14, 0.08], [0, 0.14, 0], C.cream),
    ball([0.18, 0.1, 0.18], [0, 0.23, 0], C.red),
    tube([0.02, 0.1, 0.02], [0, 0.31, 0], C.brown),
  ],
  sack: [
    ball([0.38, 0.4, 0.3], [0, 0.22, 0], C.pink),
    ...[-0.1, 0.1].map(x => box([0.05, 0.2, 0.04], [x, 0.46, 0], C.pink, [0, 0, -x])),
  ],
  dirt: [
    tube([0.72, 0.025, 0.8], [0, 0.015, 0], DIRT),
    tube([0.4, 0.025, 0.46], [0.36, 0.012, 0.2], DIRT),
    tube([0.3, 0.025, 0.36], [-0.34, 0.012, 0.26], DIRT),
  ],
  spark: [0, 1].map(i => box([0.16, 0.05, 0.05], [0, 0, 0], C.yellow, [0, 0, (i * Math.PI) / 2])),
  ...Object.fromEntries([0, 1, 2, 3, 4].map(n => [`bag${n}`, bag(n)])),
  ...Object.fromEntries(BINS.map(({ id, colour }) => [`bin-${id}`, bin(colour)])),
  arrowDown: [
    box([0.14, 0.34, 0.14], [0, 0.45, 0], C.lime),
    tube([0.46, 0.34, 0.02], [0, 0.14, 0], C.lime),
  ],
};
