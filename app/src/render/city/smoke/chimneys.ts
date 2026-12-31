// Chimneys of private houses in a tile, and which of them smoke. Pure; `findChimneys` runs in the
// worker. Nobody counted the stoves of the town: the shares are invented.
import { pieceBoxes } from '../night/light-sites';

/** Numbers per chimney: the middle of its mouth, x, y, z in m. */
export const CHIMNEY_FLOATS = 3;
/**
 * The generator draws the chimney of a town house as two crossed walls and that of a village house
 * as a square box. The vents and parapets of blocks have the same brick and are wider, m.
 */
const WIDEST = { crossed: 0.84, box: 0.7 } as const;
const SAME_CHIMNEY_M = 0.15;

interface SitePart {
  material: string;
  positions: Float32Array;
  indices: ArrayLike<number>;
}

export function findChimneys(parts: readonly SitePart[]): Float32Array {
  const pieces = parts
    .filter(({ material }) => material === 'chimney_brick')
    .flatMap(pieceBoxes)
    .map(([x0, , z0, x1, y1, z1]) => ({
      x: (x0 + x1) / 2,
      y: y1,
      z: (z0 + z1) / 2,
      wide: Math.max(x1 - x0, z1 - z0),
      deep: Math.min(x1 - x0, z1 - z0),
      taken: false,
    }))
    .filter(({ wide }) => wide < WIDEST.crossed);
  const mouths: number[] = [];
  for (const [i, piece] of pieces.entries()) {
    if (piece.taken) continue;
    let crossed = false;
    for (let k = i + 1; k < pieces.length; k++) {
      const other = pieces[k]!;
      if (Math.hypot(other.x - piece.x, other.z - piece.z) > SAME_CHIMNEY_M) continue;
      other.taken = crossed = true;
    }
    const square = piece.wide < WIDEST.box && piece.wide - piece.deep < SAME_CHIMNEY_M / 2;
    if (crossed || square) mouths.push(piece.x, piece.y, piece.z);
  }
  return new Float32Array(mouths);
}

/** Share of the houses with a fire: by day, and in the evening when everybody is at home. */
export const SMOKING = { day: 0.25, evening: 0.4 } as const;
/** A house near the edge of the share smokes faintly: no plume starts at once when it changes. */
const EDGE = 0.03;

export interface Chimney {
  x: number;
  y: number;
  z: number;
  /** 0..1, always the same for a house: the lowest have a fire first. */
  seed: number;
  /** From the eye, m; kept by `pickPlumes`. */
  away: number;
}

/** From the place alone, so that it is the same house in every game and for every player. */
const seedAt = (x: number, z: number): number => {
  const s = Math.sin(Math.round(x * 2) * 12.9898 + Math.round(z * 2) * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** The chimneys that smoke at some hour of the day. */
export function smokingChimneys(mouths: Float32Array): Chimney[] {
  const found: Chimney[] = [];
  for (let i = 0; i + 2 < mouths.length; i += CHIMNEY_FLOATS) {
    const [x, y, z] = [mouths[i]!, mouths[i + 1]!, mouths[i + 2]!];
    const seed = seedAt(x, z);
    if (seed < SMOKING.evening) found.push({ x, y, z, seed, away: 0 });
  }
  return found;
}

/** Numbers per plume: mouth x, y, z, strength 0..1, seed 0..1. */
export const PLUME_FLOATS = 5;
/** A plume fades over this last share of the way to the end of sight. */
const FADE = 0.35;

const smooth = (t: number): number => {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
};

/**
 * Writes the plumes around the eye, at most `most`, and returns how many. Where more houses smoke,
 * sight ends at the first one left out, so that a plume always comes and goes faintly. `most` may
 * have a fraction. `evening`: 0 day .. 1. Sorts `near`.
 */
export function pickPlumes(
  near: Chimney[],
  eye: ArrayLike<number>,
  { most, reach, evening }: { most: number; reach: number; evening: number },
  out: Float32Array,
): number {
  const share = SMOKING.day + (SMOKING.evening - SMOKING.day) * evening;
  for (const site of near)
    site.away =
      site.seed < share
        ? Math.hypot(site.x - eye[0]!, site.y - eye[1]!, site.z - eye[2]!)
        : Infinity;
  near.sort((a, b) => (a.away === b.away ? 0 : a.away - b.away));
  const whole = Math.floor(most);
  const first = near[whole]?.away ?? Infinity;
  const second = near[whole + 1]?.away ?? Infinity;
  const end = Math.min(
    reach,
    first < reach ? first + (Math.min(second, reach) - first) * (most - whole) : reach,
  );
  let count = 0;
  for (const { x, y, z, seed, away } of near) {
    if (away >= end || count > whole) break;
    const strength = smooth((1 - away / end) / FADE) * smooth((share - seed) / EDGE);
    out.set([x, y, z, strength, seed / SMOKING.evening], count * PLUME_FLOATS);
    count++;
  }
  return count;
}
