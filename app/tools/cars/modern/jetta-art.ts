import { DARK, SEAM, SILVER } from './art';
import type { Kit } from './types';

export function jettaArt({ front, rear, side, both }: Kit): void {
  // Corner triangles can project onto either end or side. Back both lenses on both islands.
  both(
    rear,
    [
      [0.7, 0.824],
      [0.87, 0.842],
      [0.87, 0.98],
      [0.7, 0.98],
    ],
    [179, 22, 30],
  );
  both(
    front,
    [
      [0.705, 0.589],
      [0.837, 0.605],
      [0.837, 0.705],
      [0.72, 0.705],
    ],
    [230, 119, 34],
  );
  // The Volkswagen face: a wide grille of bright bars running into slim angular headlamps.
  front.poly(
    [
      [-0.42, 0.57],
      [0.42, 0.57],
      [0.44, 0.705],
      [-0.44, 0.705],
    ],
    DARK,
  );
  for (const y of [0.595, 0.638, 0.682])
    front.line(
      [
        [-0.43, y],
        [0.43, y],
      ],
      0.014,
      SILVER,
    );
  front.ellipse(0, 0.64, 0.085, 0.085, SILVER);
  front.ellipse(0, 0.64, 0.068, 0.068, DARK);
  front.line(
    [
      [-0.035, 0.695],
      [0, 0.648],
      [0.035, 0.695],
    ],
    0.012,
    SILVER,
  );
  front.line(
    [
      [-0.058, 0.67],
      [-0.028, 0.588],
      [0, 0.636],
      [0.028, 0.588],
      [0.058, 0.67],
    ],
    0.012,
    SILVER,
  );
  front.poly(
    [
      [-0.45, 0.24],
      [0.45, 0.24],
      [0.38, 0.35],
      [-0.38, 0.35],
    ],
    DARK,
  );
  front.line(
    [
      [-0.4, 0.3],
      [0.4, 0.3],
    ],
    0.016,
    SILVER,
  );
  both(
    front,
    [
      [0.52, 0.27],
      [0.72, 0.3],
      [0.72, 0.4],
      [0.55, 0.37],
    ],
    DARK,
  );
  // Tail: two-part lamps over the corners, chrome strip on the lid, badge.
  rear.line(
    [
      [-0.34, 0.935],
      [0.34, 0.935],
    ],
    0.02,
    SILVER,
  );
  rear.ellipse(0, 0.985, 0.045, 0.045, SILVER);
  rear.ellipse(0, 0.985, 0.03, 0.03, DARK);
  rear.rect(-0.8, 0.8, 0.2, 0.46, DARK);
  both(
    rear,
    [
      [0.45, 0.4],
      [0.62, 0.4],
      [0.62, 0.43],
      [0.45, 0.43],
    ],
    [150, 20, 16],
  );
  rear.line(
    [
      [-0.58, 0.84],
      [-0.55, 0.68],
      [-0.49, 0.64],
      [0.49, 0.64],
      [0.55, 0.68],
      [0.58, 0.84],
    ],
    0.011,
    SEAM,
  );
  rear.line(
    [
      [-0.76, 0.616],
      [0, 0.6],
      [0.76, 0.616],
    ],
    0.009,
    SEAM,
  );
  // The outer lenses continue around the fenders onto the side UV islands.
  side.poly(
    [
      [0, 0.563],
      [0.25, 0.589],
      [0.435, 0.733],
      [0, 0.709],
    ],
    DARK,
  );
  side.poly(
    [
      [0, 0.58],
      [0.248, 0.604],
      [0.394, 0.719],
      [0, 0.697],
    ],
    SILVER,
  );
  side.poly(
    [
      [0.175, 0.602],
      [0.245, 0.609],
      [0.361, 0.707],
      [0.252, 0.69],
    ],
    [240, 114, 23],
  );
  side.poly(
    [
      [4.084, 0.975],
      [4.643, 0.992],
      [4.643, 0.812],
      [4.266, 0.846],
    ],
    [91, 9, 18],
  );
  side.poly(
    [
      [4.116, 0.966],
      [4.643, 0.978],
      [4.643, 0.826],
      [4.272, 0.856],
    ],
    [189, 25, 34],
  );
  side.line(
    [
      [4.17, 0.944],
      [4.643, 0.953],
    ],
    0.018,
    [246, 66, 54],
  );
  side.line(
    [
      [4.24, 0.889],
      [4.643, 0.879],
    ],
    0.015,
    [242, 58, 46],
  );
  side.line(
    [
      [4.105, 0.603],
      [4.643, 0.616],
    ],
    0.009,
    SEAM,
  );
  side.line(
    [
      [0, 0.487],
      [0.495, 0.519],
    ],
    0.009,
    SEAM,
  );
  // Flank: chrome under the windows, doors, handles, the crease and the sill.
  side.line(
    [
      [1.68, 0.945],
      [2.5, 0.965],
      [3.68, 1.03],
    ],
    0.022,
    SILVER,
  );
  side.line(
    [
      [1.55, 0.93],
      [1.52, 0.32],
      [2.6, 0.32],
      [2.6, 0.95],
    ],
    0.011,
    SEAM,
  );
  side.line(
    [
      [2.6, 0.32],
      [3.15, 0.34],
      [3.3, 0.66],
      [3.66, 0.74],
      [3.68, 1.0],
    ],
    0.011,
    SEAM,
  );
  side.line(
    [
      [0.35, 0.73],
      [2.4, 0.8],
      [4.4, 0.93],
    ],
    0.012,
    [255, 255, 255, 0.22],
  );
  side.line(
    [
      [0.35, 0.715],
      [2.4, 0.785],
      [4.4, 0.915],
    ],
    0.012,
    [0, 0, 0, 0.32],
  );
  side.rect(1.3, 3.2, 0.18, 0.29, [30, 32, 36, 0.8]);
}
