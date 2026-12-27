// Grille and roof profiles in metres, relative to each model's axle plane.
import type { Fittings, Point } from './car-fittings';

const SATIN = 0xb9c6d0;
const BLACK = 0x14161b;

/** Dark grille with two broken chrome bars and a bevelled diamond in the centre. */
export function dusterTrim(mesh: Fittings) {
  const fascia = (x: number, y: number, out: number): Point => [
    x,
    y,
    -2.16 + 0.12 * x * x + 0.24 * (y - 0.74) - out,
  ];
  for (const s of [-1, 1]) {
    const x = s * 0.602;
    mesh.box('trim', BLACK, x, 1.732, 0.646, 0.069, 0.056, 1.55);
    mesh.box('chrome', SATIN, x + s * 0.036, 1.735, 0.646, 0.006, 0.025, 1.38);
    for (const z of [-0.072, 1.36]) mesh.box('trim', BLACK, x, 1.684, z, 0.08, 0.113, 0.184);
    for (let i = 0; i < 5; i++) {
      const lo = s * 0.092 * i,
        hi = s * 0.092 * (i + 1);
      const a = Math.min(lo, hi),
        b = Math.max(lo, hi);
      mesh.face(
        'trim',
        BLACK,
        fascia(a, 0.693, 0.012),
        fascia(a, 0.887, 0.012),
        fascia(b, 0.887, 0.012),
        fascia(b, 0.693, 0.012),
      );
      if (i === 0) continue;
      for (const y of [0.755, 0.829]) {
        const left = a + 0.004,
          right = b - 0.004;
        mesh.face(
          'chrome',
          SATIN,
          fascia(left, y, 0.021),
          fascia(left, y + 0.021, 0.018),
          fascia(right, y + 0.021, 0.018),
          fascia(right, y, 0.021),
        );
        mesh.face(
          'chrome',
          0x454954,
          fascia(left, y - 0.018, 0.015),
          fascia(left, y, 0.021),
          fascia(right, y, 0.021),
          fascia(right, y - 0.018, 0.015),
        );
      }
    }
  }
  const corner = (i: number, r: number, h: number): Point => {
    const a = (-i * Math.PI) / 2;
    return fascia(0.096 * r * Math.cos(a), 0.795 + 0.119 * r * Math.sin(a), h);
  };
  for (let i = 0; i < 4; i++) {
    mesh.face(
      'chrome',
      0xe8ecf2,
      corner(i, 1, 0.021),
      corner(i + 1, 1, 0.021),
      corner(i + 1, 0.78, 0.053),
      corner(i, 0.78, 0.053),
    );
    mesh.face(
      'chrome',
      0x82858a,
      corner(i, 0.78, 0.053),
      corner(i + 1, 0.78, 0.053),
      corner(i + 1, 0.56, 0.022),
      corner(i, 0.56, 0.022),
    );
  }
}

/** Flat chrome frame and horizontal slats of the 2107. */
export function classicGrille(mesh: Fittings) {
  const half = 0.323;
  mesh.box('trim', BLACK, 0, 0.733, -2.013, half * 2, 0.21, 0.03);
  for (let i = 0; i < 7; i++) {
    const y = 0.637 + i * 0.032;
    mesh.box('chrome', SATIN, 0, y, -2.035, half * 2, 0.008, 0.015);
  }
  for (const s of [-1, 1]) {
    mesh.box('chrome', SATIN, s * half, 0.733, -2.034, 0.014, 0.225, 0.018);
    mesh.box('chrome', SATIN, 0, 0.733 + s * 0.108, -2.034, half * 2, 0.013, 0.018);
  }
  mesh.box('chrome', SATIN, 0, 0.733, -2.045, 0.056, 0.073, 0.013);
  mesh.box('gloss', 0x222531, 0, 0.733, -2.053, 0.046, 0.062, 0.007);
}
