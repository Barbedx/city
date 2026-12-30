// What every wooden figure is made with: its stump, and helpers for strokes and beads.
import type { Bead, Stroke } from './carve';
import { drum, type Field, type Point } from './field';

export interface Figure {
  field: Field;
  /** Half width, height and half depth of the space it needs, m. */
  reach: Point;
  strokes: Stroke[];
  beads: Bead[];
  /** Colour of the bare wood. */
  wood: number;
}

/** Figures are drawn with the top of their stump here, m. */
const TOP_M = 0.34;
/** Then all of it is raised by this much: the grass of summer hides a lower stump. */
export const LIFT_M = 0.16;
/** How deep the log goes, before it is raised, m. */
export const FOOT_M = -0.3 - LIFT_M;

/** The stump: not quite round, wider at the roots. */
export function stump(r: number, phase: number): Field {
  const log = drum([0, FOOT_M, 0], TOP_M, r);
  return (x, y, z) => {
    const a = Math.atan2(z, x);
    const lobes = Math.sin(3 * a + phase) * 0.012 + Math.sin(5 * a + 2 * phase) * 0.009;
    const low = Math.min(1, Math.max(0, (0.16 - y) / 0.36));
    const root = low * low * 0.075 * (1 + 0.55 * Math.sin(4 * a + phase));
    return (log(x, y, z) - lobes - root) * 0.85;
  };
}

export const mirrored = (strokes: Stroke[]): Stroke[] => [
  ...strokes,
  ...strokes.map(s => ({ ...s, line: s.line.map(([x, y, z]): Point => [-x, y, z]) })),
];
export const pair = ({ at: [x, y, z], ...rest }: Bead): Bead[] => [
  { ...rest, at: [x, y, z] },
  { ...rest, at: [-x, y, z] },
];
/** An arc about the z axis at the depth `z`; angles in turns, 0 = its left hand, up is a quarter. */
export const arc = (
  [cx, cy, z]: Point,
  rx: number,
  ry: number,
  from: number,
  to: number,
  steps: number,
): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = 2 * Math.PI * (from + ((to - from) * i) / steps);
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), z];
  });

/** The front half of a level circle. */
export const rim = ([cx, y, cz]: Point, r: number, steps: number): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = Math.PI * (0.12 + (0.76 * i) / steps);
    return [cx + r * Math.cos(a), y, cz - r * Math.sin(a)];
  });
