// A hard roof that folds into the boot: which cells of the shell belong to which moving piece, the
// inner side of those pieces, and the open cabin and boot under them.
import { ROOF_LINKS, ROOF_PIECE } from '../../../src/traffic/car-roof';
import type { Vec3 } from '../soup';
import type { Profile, Shape } from './loft';
import { BLACK, type Look, type Soup } from './soup';

/** Distances from the nose, m. */
export interface Fold {
  /** Rear edge of the fixed windscreen frame. */
  header: number;
  /** Between the front and the rear panel of the roof. */
  split: number;
  /** Front edge of the boot lid, behind the rear seats. */
  shelf: number;
  /** Rear edge of the boot lid. */
  tail: number;
}

const inside = (r: number, g: number, b: number): Look => ({ part: 'interior', colour: [r, g, b] });
const LINING = inside(0.34, 0.34, 0.35);
const TUB = inside(0.17, 0.175, 0.185);
const FLOOR = inside(0.1, 0.1, 0.105);
const LINK = inside(0.2, 0.205, 0.215);
const SEAT = inside(0.42, 0.28, 0.19);
/** Between the sheet and its lining, m. */
const THICK_M = 0.026;
/** Segments of a cross-section (loft.ts): shoulder of the deck, window band, rail of the roof. */
const DECK = 8;
const BAND = 9;
const RAIL = 10;

export function pieceOf(fold: Fold, shape: Shape, segment: number, d: number): number {
  const base = shape.screen[3];
  if (segment >= DECK && d > base) return d < fold.tail ? ROOF_PIECE.lid : ROOF_PIECE.none;
  if (segment === BAND) {
    const [first, last] = [shape.windows[0]!, shape.windows.at(-1)!];
    if (d > first[0] && d < last[1]) return ROOF_PIECE.window;
    return d > last[1] ? ROOF_PIECE.rear : ROOF_PIECE.none;
  }
  if (segment < RAIL || d < fold.header) return ROOF_PIECE.none;
  return d < fold.split ? ROOF_PIECE.front : ROOF_PIECE.rear;
}

/** Inner side and rubber edges of a painted cell: a folding roof shows them. */
export function lineRoof(
  soup: Soup,
  fold: Fold,
  shape: Shape,
  segment: number,
  d0: number,
  d1: number,
  [a, b, c, e]: readonly [Vec3, Vec3, Vec3, Vec3],
): void {
  const { piece } = soup;
  const [cowl, , , base] = shape.screen;
  const frame = segment >= BAND && d0 >= cowl && d1 <= fold.header + 1e-6;
  if (piece === ROOF_PIECE.window || (!piece && !frame)) return;
  const inner = ([x, y, z]: Vec3): Vec3 => [
    x - Math.sign(x) * Math.min(Math.abs(x), segment > RAIL ? 0 : THICK_M),
    y - (segment === BAND ? 0 : THICK_M),
    z,
  ];
  const [ia, ib, ic, ie] = [inner(a), inner(b), inner(c), inner(e)];
  const side = Math.sign(a[0]) || Math.sign(e[0]) || 1;
  soup.quad(ia, ib, ic, ie, segment <= RAIL ? [-side, -0.5, 0] : [0, -1, 0], LINING);
  const edge = (d: number, marks: readonly number[]): boolean =>
    marks.some(mark => Math.abs(mark - d) < 1e-6);
  if (edge(d0, [fold.header, fold.split, base])) soup.quad(a, b, ib, ia, [0, 0, -1], BLACK);
  if (edge(d1, [fold.header, fold.split, base, fold.tail]))
    soup.quad(e, c, ic, ie, [0, 0, 1], BLACK);
  const lowest = piece === ROOF_PIECE.lid ? DECK : d0 > shape.windows.at(-1)![1] ? BAND : RAIL;
  if (segment === lowest) soup.quad(a, e, ie, ia, [side * 0.2, -1, 0], BLACK);
}

/** The links of the front panel: flat bars, wide at the belt and narrow under the roof, m. */
const LINK_X = { low: 0.655, high: 0.5 } as const;
const LINK_WIDE_M = 0.034;
const LINK_THICK_M = 0.014;

function links(soup: Soup): void {
  const [up, back] = ROOF_LINKS.link;
  const half = LINK_WIDE_M / 2 / Math.hypot(up, back);
  for (const name of ['arm', 'brace'] as const) {
    soup.piece = ROOF_PIECE[name];
    const [y, z] = ROOF_LINKS[name];
    for (const side of [-1, 1]) {
      // The four edges of a bar at its lower (0) and upper (1) joint.
      const at = (end: 0 | 1, wide: 1 | -1, thick: 1 | -1): Vec3 => [
        side * ((end ? LINK_X.high : LINK_X.low) + (thick * LINK_THICK_M) / 2),
        y + end * up - wide * half * back,
        z + end * back + wide * half * up,
      ];
      for (const s of [1, -1] as const) {
        const flat = [side * s, 0, 0] as const;
        const edge = [0, -s * back, s * up] as const;
        soup.quad(at(0, -1, s), at(1, -1, s), at(1, 1, s), at(0, 1, s), [...flat], LINK);
        soup.quad(at(0, s, -1), at(1, s, -1), at(1, s, 1), at(0, s, 1), [...edge], LINK);
      }
    }
  }
  soup.piece = 0;
}

/** What the open roof shows: floor, walls, bulkheads, plain seats for afar, shelf and boot. */
export function tub(soup: Soup, profile: Profile, fold: Fold): void {
  const { shape } = profile;
  const middle = shape.length / 2;
  const [cowl, , , base] = shape.screen;
  const FLOOR_Y = 0.245;
  const WALL_X = 0.69;
  const BOOT_Y = 0.36;
  const BOOT_X = 0.62;
  // Above the wheels the boot is wide enough for the roof.
  const LEDGE_Y = 0.66;
  const LEDGE_X = 0.74;
  // The corners of the tail are round: the boot narrows towards it.
  const TAIL_X = 0.6;
  const edge = (d: number): number =>
    Math.min(profile.half(d) - 0.06, TAIL_X + Math.max(0, fold.tail - d));
  const top = (d: number): number => profile.belt(d) - 0.004;
  // Walls lean in from the belt to the door cards, then go down to the floor.
  const wall = (from: number, to: number, x: number, floor: number): void => {
    const steps = Math.ceil((to - from) / 0.35);
    for (let i = 0; i < steps; i++) {
      const [d0, d1] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
      for (const side of [1, -1]) {
        const at = (d: number, px: number, y: number): Vec3 => [
          Math.min(px, edge(d)) * side,
          y,
          d - middle,
        ];
        const shoulder = (d: number): Vec3 => at(d, x, top(d) - 0.1);
        soup.quad(
          at(d0, edge(d0), top(d0)),
          at(d1, edge(d1), top(d1)),
          shoulder(d1),
          shoulder(d0),
          [-side, 1, 0],
          TUB,
        );
        soup.quad(
          shoulder(d0),
          shoulder(d1),
          at(d1, x, floor),
          at(d0, x, floor),
          [-side, 0, 0],
          TUB,
        );
      }
    }
  };
  const level = (from: number, to: number, x: number, y: number, up: 1 | -1, look: Look): void =>
    soup.quad(
      [-x, y, from - middle],
      [x, y, from - middle],
      [x, y, to - middle],
      [-x, y, to - middle],
      [0, up, 0],
      look,
    );
  const across = (d: number, low: number, faces: 1 | -1): void =>
    soup.quad(
      [-edge(d), low, d - middle],
      [edge(d), low, d - middle],
      [edge(d), top(d), d - middle],
      [-edge(d), top(d), d - middle],
      [0, 0, faces],
      TUB,
    );
  const front = cowl + 0.06;
  wall(front, fold.shelf, WALL_X, FLOOR_Y);
  level(front, fold.shelf, WALL_X, FLOOR_Y, 1, FLOOR);
  across(front, FLOOR_Y, 1);
  across(fold.shelf, FLOOR_Y, -1);
  wall(fold.shelf + 0.02, fold.tail, LEDGE_X, LEDGE_Y);
  for (const side of [1, -1]) {
    const corner = (x: number, y: number, d: number): Vec3 => [
      Math.min(x, edge(d)) * side,
      y,
      d - middle,
    ];
    const [near, far] = [fold.shelf + 0.02, fold.tail];
    const strip = (x: number, y: number, outward: Vec3): void =>
      soup.quad(
        corner(BOOT_X, LEDGE_Y, near),
        corner(x, y, near),
        corner(x, y, far),
        corner(BOOT_X, LEDGE_Y, far),
        outward,
        TUB,
      );
    strip(LEDGE_X, LEDGE_Y, [0, 1, 0]);
    strip(BOOT_X, BOOT_Y, [-side, 0, 0]);
  }
  level(fold.shelf + 0.02, fold.tail, BOOT_X, BOOT_Y, 1, FLOOR);
  across(fold.shelf + 0.02, BOOT_Y, 1);
  across(fold.tail, BOOT_Y, -1);
  // The shelf behind the rear seats rises with the lid.
  soup.piece = ROOF_PIECE.lid;
  const shelfY = top(base) - 0.012;
  level(fold.shelf, base, edge(base) - 0.02, shelfY, 1, TUB);
  level(fold.shelf, base, edge(base) - 0.02, shelfY - 0.02, -1, TUB);
  soup.piece = 0;
  links(soup);
  // Inside the fitted dashboard and seats of the nearest level (cabin-shell.ts).
  soup.box([0, 0.86, cowl + 0.27 - middle], [1.3, 0.13, 0.3], TUB);
  for (const [z, eye] of [
    [0.1, 1.18],
    [0.88, 1.122],
  ] as const)
    for (const x of [-0.355, 0.355]) {
      soup.box([x, eye - 0.75, z - 0.13], [0.38, 0.13, 0.4], SEAT);
      soup.box([x, eye - 0.42, z + 0.13], [0.36, 0.56, 0.07], SEAT);
      soup.box([x, eye - 0.06, z + 0.195], [0.19, 0.13, 0.05], SEAT);
    }
}
