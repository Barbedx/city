// The figures of the tales: the old man of the woods, the fox with the round loaf, the mitten.
import type { Stroke } from './carve';
import { ball, blend, both, chain, cut, drum, join, limb, type Point } from './field';
import { arc, mirrored, pair, stump, type Figure } from './shapes';

/** The old man of the woods under his mushroom. */
export function woodsman(): Figure {
  const robe = drum([0, 0.3, 0.03], 1.2, 0.36, 0.25);
  const head = ball([0, 1.42, -0.02], [0.22, 0.24, 0.21]);
  const dome = cut(0.03, ball([0, 1.63, 0.03], [0.52, 0.35, 0.5]), (_x, y) => y - 1.63);
  const cap = join(dome, blend(0.05, ball([0, 1.63, 0.03], [0.36, 0.05, 0.35])));
  const beard = chain(
    [[0, 1.32, -0.13], 0.17],
    [[0, 1.08, -0.24], 0.145],
    [[0.02, 0.84, -0.3], 0.09],
    [[0.05, 0.64, -0.33], 0.02],
  );
  const whiskers = both(
    chain([[0.02, 1.36, -0.24], 0.04], [[0.12, 1.31, -0.25], 0.045], [[0.23, 1.2, -0.19], 0.012]),
  );
  const nose = blend(0.03, limb([0, 1.46, -0.21], [0, 1.4, -0.265], 0.03, 0.055));
  const brows = both(
    chain([[0.045, 1.525, -0.215], 0.022], [[0.1, 1.54, -0.2], 0.03], [[0.18, 1.49, -0.15], 0.014]),
  );
  const arms = both(
    chain([[0.28, 1.12, 0.02], 0.1], [[0.38, 0.88, -0.1], 0.1], [[0.2, 0.8, -0.31], 0.07]),
  );
  const staff = chain(
    [[0.27, 0.3, -0.3], 0.045],
    [[0.24, 0.8, -0.36], 0.04],
    [[0.27, 1.12, -0.36], 0.045],
    [[0.36, 1.28, -0.33], 0.06],
  );
  const field = join(
    blend(0.05, stump(0.4, 2.2), robe),
    blend(0.05, blend(0.08, robe, head), beard),
    blend(0.03, arms, robe),
    cap,
    whiskers,
    nose,
    brows,
    staff,
  );
  const hair = [-0.09, -0.045, 0, 0.045, 0.09].map((x, i): Stroke => ({
    line: [
      [x, 1.22 - Math.abs(x), -0.34],
      [x * 1.05 + 0.005, 1.05, -0.38],
      [x * 0.7 + 0.01, 0.9, -0.38],
      [x * 0.35 + 0.025, 0.78 + (i % 2) * 0.03, -0.38],
    ],
    width: 0.02,
  }));
  const folds = [0.24, 0.32].map((x): Stroke => ({
    line: [
      [x * 0.8, 0.68, -0.2],
      [x * 0.88, 0.52, -0.22],
      [x * 0.92, 0.38, -0.23],
    ],
    width: 0.026,
  }));
  return {
    field,
    reach: [0.58, 2.02, 0.58],
    strokes: [...hair, ...mirrored(folds)],
    beads: pair({ at: [0.085, 1.475, -0.2], r: [0.032, 0.026, 0.026], tone: 0.27 }),
    wood: 0x8d7a60,
  };
}

/** The fox with the round loaf on its nose. */
export function fox(): Figure {
  const body = blend(
    0.14,
    ball([0, 0.62, 0.08], [0.33, 0.36, 0.33]),
    limb([0, 0.75, 0.05], [0, 1.12, -0.03], 0.26, 0.17),
  );
  const head = ball([0, 1.3, -0.06], [0.215, 0.18, 0.2]);
  const cheeks = both(limb([0.12, 1.28, -0.08], [0.24, 1.2, -0.02], 0.09, 0.02));
  const snout = limb([0, 1.29, -0.16], [0, 1.43, -0.36], 0.115, 0.045);
  const ears = cut(
    0.015,
    both(limb([0.13, 1.4, 0.03], [0.2, 1.67, 0.07], 0.09, 0.012)),
    both(limb([0.135, 1.43, -0.05], [0.195, 1.6, 0.0], 0.05, 0.005)),
  );
  const legs = both(
    chain([[0.12, 1.0, -0.12], 0.09], [[0.12, 0.62, -0.25], 0.07], [[0.12, 0.38, -0.29], 0.065]),
  );
  const paws = both(ball([0.12, 0.37, -0.33], [0.075, 0.05, 0.085]));
  const haunches = both(ball([0.27, 0.55, 0.02], [0.13, 0.22, 0.23]));
  const tail = chain(
    [[0.12, 0.46, 0.33], 0.09],
    [[0.36, 0.5, 0.25], 0.13],
    [[0.46, 0.7, 0.08], 0.14],
    [[0.45, 0.95, 0.0], 0.1],
    [[0.38, 1.13, 0.02], 0.015],
  );
  const loaf = ball([0, 1.63, -0.34], 0.185);
  const field = join(
    blend(0.05, stump(0.41, 3.1), body),
    blend(0.05, blend(0.08, body, head), cheeks, snout, ears),
    blend(0.025, blend(0.05, legs, body), paws),
    blend(0.03, haunches, body),
    tail,
    loaf,
  );
  return {
    field,
    reach: [0.64, 1.88, 0.58],
    strokes: [
      ...mirrored([
        {
          line: [
            [0.05, 1.05, -0.24],
            [0.045, 0.97, -0.24],
            [0.02, 0.9, -0.25],
          ],
          width: 0.022,
        },
        {
          line: [
            [0.045, 0.88, -0.25],
            [0.04, 0.8, -0.25],
            [0.015, 0.73, -0.25],
          ],
          width: 0.022,
        },
        {
          line: [
            [0.1, 0.4, -0.41],
            [0.1, 0.36, -0.42],
          ],
          width: 0.014,
        },
        {
          line: [
            [0.14, 0.4, -0.41],
            [0.14, 0.36, -0.42],
          ],
          width: 0.014,
        },
        {
          line: [
            [0.05, 1.36, -0.29],
            [0.09, 1.3, -0.22],
            [0.13, 1.24, -0.16],
          ],
          width: 0.018,
        },
      ]),
      {
        line: [
          [0.57, 0.86, -0.05],
          [0.58, 0.92, 0.0],
          [0.55, 0.88, 0.07],
        ],
        width: 0.022,
      },
      {
        line: [
          [0.6, 0.62, -0.02],
          [0.61, 0.72, 0.04],
          [0.6, 0.66, 0.13],
        ],
        width: 0.022,
      },
      { line: arc([0, 1.63, -0.52], 0.085, 0.07, 0.55, 0.95, 7), width: 0.022 },
    ],
    beads: [
      ...pair({ at: [0.098, 1.365, -0.222], r: [0.034, 0.022, 0.026], tone: 0.24 }),
      ...pair({ at: [0.065, 1.675, -0.51], r: [0.024, 0.03, 0.02], tone: 0.24 }),
      { at: [0, 1.625, -0.522], r: [0.022, 0.018, 0.022], tone: 0.7 },
    ],
    wood: 0x9b7650,
  };
}

/** The mitten of the tale, and the mouse that moved in first. */
export function mitten(far: boolean): Figure {
  const hand = blend(
    0.1,
    ball([0, 0.72, 0], [0.37, 0.42, 0.27]),
    drum([0, 0.8, 0], 1.18, 0.33, 0.29, 0.78),
  );
  const thumb = chain(
    [[0.24, 0.66, -0.02], 0.13],
    [[0.44, 0.84, -0.04], 0.12],
    [[0.5, 1.02, -0.04], 0.095],
  );
  const cuff = (() => {
    const ring = cut(
      0.02,
      drum([0, 1.15, 0], 1.42, 0.33, 0.35, 0.8),
      drum([0, 1.36, 0], 1.6, 0.28, 0.3, 0.76),
    );
    return (x: number, y: number, z: number) =>
      ring(x, y, z) - (far ? 0 : 0.013) * Math.cos(18 * Math.atan2(z / 0.8, x));
  })();
  const head = ball([-0.02, 1.52, -0.06], [0.185, 0.17, 0.19]);
  const snout = limb([-0.02, 1.5, -0.18], [-0.02, 1.45, -0.34], 0.1, 0.03);
  const round = join(
    ball([0.17, 1.72, 0], [0.14, 0.14, 0.05]),
    ball([-0.21, 1.72, 0], [0.14, 0.14, 0.05]),
  );
  // From afar the hollows of the ears and the ribs of the cuff would only take triangles away.
  const ears = far
    ? round
    : cut(
        0.02,
        round,
        ball([0.17, 1.72, -0.07], [0.095, 0.095, 0.055]),
        ball([-0.21, 1.72, -0.07], [0.095, 0.095, 0.055]),
      );
  const paws = join(
    ball([0.13, 1.43, -0.25], [0.055, 0.05, 0.06]),
    ball([-0.17, 1.43, -0.24], [0.055, 0.05, 0.06]),
  );
  const field = join(
    blend(0.05, stump(0.4, 4), blend(0.07, hand, thumb)),
    cuff,
    blend(0.05, head, snout, ears),
    paws,
  );
  // An eight-pointed star of embroidery, as spokes and a rim of notches.
  const star: Stroke[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const at = (r: number, turn = 0): Point => [
      -0.02 + r * Math.cos(a + turn),
      0.84 + r * Math.sin(a + turn),
      -0.27,
    ];
    star.push({ line: [at(0.03), at(0.1), at(0.17)], width: 0.032 });
    star.push({ line: [at(0.13, 0.25), at(0.17, 0.39), at(0.13, 0.535)], width: 0.02 });
  }
  return {
    field,
    reach: [0.64, 1.9, 0.52],
    strokes: [
      ...star,
      ...[-1, 1].flatMap((side): Stroke[] =>
        [0.012, -0.022].map(dy => ({
          line: [
            [-0.02 + side * 0.045, 1.475 + dy * 0.6, -0.27],
            [-0.02 + side * 0.11, 1.475 + dy * 1.6, -0.24],
          ],
          width: 0.01,
        })),
      ),
    ],
    beads: [
      { at: [0.055, 1.565, -0.215], r: 0.03, tone: 0.23 },
      { at: [-0.095, 1.565, -0.215], r: 0.03, tone: 0.23 },
      { at: [-0.02, 1.455, -0.355], r: [0.03, 0.026, 0.025], tone: 0.25 },
    ],
    wood: 0x94805f,
  };
}
