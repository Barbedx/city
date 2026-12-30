// The figures of the woods and the yard: an owl, a bear and a rooster.
import type { Stroke } from './carve';
import { ball, blend, both, chain, cut, drum, join, limb, type Field } from './field';
import { arc, mirrored, pair, rim, stump, type Figure } from './shapes';

export function owl(): Figure {
  const body = ball([0, 0.93, 0.02], [0.37, 0.66, 0.33]);
  const head = ball([0, 1.52, 0], [0.35, 0.29, 0.3]);
  const tufts = both(limb([0.2, 1.68, -0.08], [0.31, 1.96, -0.05], 0.1, 0.025));
  const faces = both(ball([0.145, 1.52, -0.25], [0.16, 0.16, 0.075]));
  const sockets = both(ball([0.145, 1.52, -0.36], [0.115, 0.115, 0.075]));
  const brows = both(
    chain([[0.02, 1.6, -0.32], 0.04], [[0.17, 1.72, -0.27], 0.045], [[0.3, 1.86, -0.1], 0.04]),
  );
  const beak = chain(
    [[0, 1.52, -0.32], 0.04],
    [[0, 1.42, -0.37], 0.045],
    [[0, 1.33, -0.35], 0.015],
  );
  const wings = both(ball([0.35, 0.92, 0.03], [0.1, 0.52, 0.27]));
  const feet = both(
    join(
      limb([0.1, 0.4, -0.24], [0.07, 0.36, -0.36], 0.05, 0.035),
      limb([0.14, 0.4, -0.24], [0.17, 0.36, -0.35], 0.05, 0.035),
    ),
  );
  const field = join(
    blend(0.05, stump(0.4, 0.4), body),
    cut(0.02, blend(0.05, blend(0.12, body, head), tufts, faces), sockets),
    blend(0.02, brows, beak),
    blend(0.02, wings, feet),
  );
  const feathers: Stroke[] = [];
  for (const [row, y] of [1.16, 1.02, 0.88, 0.74, 0.6].entries())
    for (const x of row % 2 ? [-0.17, -0.057, 0.057, 0.17] : [-0.114, 0, 0.114])
      feathers.push({ line: arc([x, y, -0.3], 0.05, 0.065, 0.5, 1, 4), width: 0.018 });
  const quills = [0.12, 0, -0.12].map((dz, i): Stroke => ({
    line: [
      [0.47, 1.18 - i * 0.05, dz * 0.8 + 0.02],
      [0.48, 0.95 - i * 0.04, dz + 0.03],
      [0.45, 0.68, dz * 0.8 + 0.05],
    ],
    width: 0.022,
  }));
  return {
    field,
    reach: [0.54, 2.02, 0.54],
    strokes: [
      ...feathers,
      ...mirrored([
        ...quills,
        { line: arc([0.145, 1.52, -0.32], 0.1, 0.1, 0.42, 1.12, 9), width: 0.016 },
      ]),
    ],
    beads: pair({ at: [0.14, 1.52, -0.285], r: [0.055, 0.055, 0.045], tone: 0.22 }),
    wood: 0x9a8468,
  };
}

/** A bear with a small keg of honey. */
export function bear(): Figure {
  const body = ball([0, 0.84, 0.04], [0.4, 0.55, 0.34]);
  const head = ball([0, 1.5, -0.03], [0.28, 0.26, 0.26]);
  const muzzle = ball([0, 1.43, -0.27], [0.13, 0.11, 0.14]);
  const ears = cut(
    0.02,
    both(ball([0.22, 1.73, 0], [0.1, 0.1, 0.06])),
    both(ball([0.22, 1.73, -0.08], [0.06, 0.06, 0.05])),
  );
  const legs = both(limb([0.25, 0.5, 0], [0.27, 0.46, -0.34], 0.17, 0.12));
  const soles = both(ball([0.27, 0.47, -0.42], [0.12, 0.13, 0.06]));
  const arms = both(
    chain([[0.32, 1.16, 0], 0.13], [[0.42, 0.93, -0.16], 0.11], [[0.2, 0.86, -0.38], 0.085]),
  );
  const keg = (() => {
    const inner = drum([0, 0.66, -0.36], 1.04, 0.155, 0.155);
    return join(
      (x: number, y: number, z: number) => inner(x, y, z) - 0.03 * (1 - ((y - 0.85) / 0.2) ** 2),
      drum([0, 1.03, -0.36], 1.07, 0.125),
    );
  })();
  const field = join(
    blend(0.04, stump(0.42, 1.3), blend(0.1, body, legs)),
    blend(0.05, blend(0.12, body, head), muzzle, ears),
    blend(0.03, soles, legs),
    keg,
    blend(0.04, arms, body),
  );
  const fur = [
    [0.13, 1.21, -0.24],
    [0.2, 1.1, -0.24],
    [0.33, 0.72, -0.17],
  ].map(([x, y, z]): Stroke => ({
    line: [
      [x!, y!, z!],
      [x! + 0.02, y! - 0.06, z!],
      [x! + 0.02, y! - 0.12, z!],
    ],
    width: 0.02,
  }));
  const toes = [-0.05, 0, 0.05].map((dx): Stroke => ({
    line: [
      [0.27 + dx, 0.6, -0.45],
      [0.27 + dx, 0.53, -0.48],
    ],
    width: 0.018,
  }));
  return {
    field,
    reach: [0.58, 1.9, 0.6],
    strokes: [
      ...mirrored([...fur, ...toes]),
      ...[0.73, 0.95].map((y): Stroke => ({ line: rim([0, y, -0.36], 0.185, 7), width: 0.026 })),
      { line: arc([0, 1.42, -0.39], 0.075, 0.045, 0.55, 0.95, 6), width: 0.018 },
      {
        line: [
          [0, 1.45, -0.41],
          [0, 1.41, -0.41],
          [0, 1.375, -0.4],
        ],
        width: 0.014,
      },
    ],
    beads: [
      ...pair({ at: [0.1, 1.565, -0.262], r: 0.03, tone: 0.25 }),
      { at: [0, 1.485, -0.395], r: [0.055, 0.036, 0.035], tone: 0.28 },
    ],
    wood: 0x86684a,
  };
}

export function rooster(): Figure {
  const core = drum([0, 0.3, 0.02], 0.7, 0.2, 0.22);
  const body = ball([0, 0.86, 0.04], [0.27, 0.3, 0.37]);
  const neck = limb([0, 1.0, -0.14], [0, 1.5, -0.17], 0.24, 0.12);
  const head = ball([0, 1.57, -0.19], [0.13, 0.14, 0.15]);
  const comb = join(
    ball([0, 1.74, -0.27], [0.04, 0.09, 0.055]),
    ball([0, 1.79, -0.18], [0.04, 0.12, 0.06]),
    ball([0, 1.76, -0.08], [0.04, 0.11, 0.06]),
    ball([0, 1.68, 0], [0.038, 0.09, 0.055]),
  );
  const beak = chain(
    [[0, 1.58, -0.31], 0.055],
    [[0, 1.555, -0.4], 0.035],
    [[0, 1.51, -0.45], 0.01],
  );
  const wattles = both(ball([0.04, 1.43, -0.3], [0.035, 0.085, 0.045]));
  const wings = both(ball([0.25, 0.88, 0.08], [0.085, 0.2, 0.27]));
  const plume = (x: number, top: number, out: number, r: number): Field =>
    chain(
      [[x * 0.4, 0.95, 0.25], r],
      [[x, top - 0.12, 0.33 + out * 0.3], r],
      [[x, top, 0.36 + out * 0.65], r * 0.9],
      [[x, top - 0.18, 0.36 + out], r * 0.35],
    );
  const tail = join(
    plume(0, 1.62, 0.24, 0.085),
    plume(0.09, 1.45, 0.26, 0.075),
    plume(-0.09, 1.47, 0.26, 0.075),
    plume(0.02, 1.24, 0.26, 0.075),
  );
  const feet = both(
    join(
      limb([0.1, 0.4, -0.12], [0.06, 0.36, -0.32], 0.045, 0.028),
      limb([0.11, 0.4, -0.12], [0.17, 0.36, -0.3], 0.045, 0.028),
    ),
  );
  const field = join(
    blend(0.08, stump(0.41, 5.2), core),
    blend(0.12, core, body),
    blend(0.06, blend(0.1, body, neck), head),
    comb,
    beak,
    wattles,
    blend(0.03, wings, body),
    blend(0.04, tail, body),
    feet,
  );
  const mane = [
    [0.05, 1.32, -0.3],
    [0.12, 1.27, -0.27],
    [0.17, 1.2, -0.2],
    [0.17, 1.24, -0.08],
    [0.08, 1.15, -0.35],
  ].map(([x, y, z]): Stroke => ({
    line: [
      [x!, y!, z!],
      [x! * 1.15, y! - 0.08, z!],
      [x! * 1.2, y! - 0.17, z!],
    ],
    width: 0.022,
  }));
  const quills = [0, 1, 2].map((i): Stroke => ({
    line: [
      [0.34, 0.97 - i * 0.07, -0.06 + i * 0.01],
      [0.35, 0.92 - i * 0.065, 0.08],
      [0.33, 0.9 - i * 0.05, 0.24],
    ],
    width: 0.022,
  }));
  return {
    field,
    reach: [0.54, 1.98, 0.72],
    strokes: mirrored([...mane, ...quills]),
    beads: pair({ at: [0.112, 1.6, -0.235], r: [0.024, 0.027, 0.027], tone: 0.22 }),
    wood: 0xa08056,
  };
}
