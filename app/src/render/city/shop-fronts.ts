// Match the shop fronts made by 22_frontage.py in the tile worker. Doors and windows of
// houses use the same glass, and some boards are turned back to front in the map.
import type { PackOptions } from './page-pack';
import type { PageLook } from './page-format';
import type { SourcePart } from './page-source';
import { shopHardware, type ShopHardware } from './shop-hardware';
import { addWallCoordinates, flatSides, type MatchPane, type Side } from './wall-coordinates';
import { DISPLAY_ROW, ENTRY_ROW, SHOP_COLUMN, SHOP_SHEET, SIGN_COUNT, signUv } from './shop-sheet';

interface Centre {
  x: number;
  y: number;
  z: number;
}
interface Lip extends Centre {
  width: number;
  height: number;
}
export interface ShopWindow {
  x: number;
  z: number;
  tx: number;
  tz: number;
}
interface Front extends Centre {
  // The right-hand direction of someone on the street facing this shop.
  tx: number;
  tz: number;
  design: number;
  lip: Lip;
  depth: number;
}

// Dimensions in metres. Tile quantisation moves each edge by up to about a centimetre.
const BOARD_H = 0.5;
const CANOPY_H = 0.15;
const MIN_BOARD_W = 2.35;
const MAX_BOARD_W = 3.65;
const MIN_FILL = 0.97;
const TOLERANCE = 0.04;
const CANOPY_DROP = 0.5;
const SHORT_OVERHANG = 0.435;
const LONG_OVERHANG = 1.51;
const SHORT_CANOPY = 0.55;
const LONG_CANOPY = 1.1;
const OPENING_OFFSET = 1;
const ENTRY_W = 1.14;
const ENTRY_H = 2.6;
const ENTRY_DROP = 3.45;
const DISPLAY_MIN_W = 1.84;
const DISPLAY_MAX_W = 2.24;
const DISPLAY_MIN_H = 1.86;
const DISPLAY_MAX_H = 2.06;
const DISPLAY_DROP = 2.63;

function centre(part: SourcePart, f: Side): Centre {
  const { positions } = part;
  const x = positions[f.start * 3]!;
  const z = positions[f.start * 3 + 2]!;
  const shift = (f.left + f.right) / 2 - x * f.tx - z * f.tz;
  return { x: x + shift * f.tx, y: (f.low + f.high) / 2, z: z + shift * f.tz };
}

const fits = (value: number, metres: number) => Math.abs(value - metres) <= TOLERANCE;

function canopies(parts: SourcePart[]): Lip[] {
  const out: Lip[] = [];
  for (const part of parts) {
    if (!part.material.startsWith('awning_')) continue;
    for (const side of flatSides(part).sides)
      if (fits(side.high - side.low, CANOPY_H) && side.right - side.left > MIN_BOARD_W)
        out.push({
          ...centre(part, side),
          width: side.right - side.left,
          height: side.high - side.low,
        });
  }
  return out;
}

/** Stable over quantisation and triangle order. A pair of shop openings is 2 m apart. */
function designAt({ x, z }: Centre): number {
  const pitch = 2 * OPENING_OFFSET;
  const seed =
    Math.sin(Math.round(x / pitch) * 12.9898 + Math.round(z / pitch) * 78.233) * 43758.5453;
  return Math.floor((seed - Math.floor(seed)) * SIGN_COUNT);
}

/** The outer lip of the canopy sits in front of the writing. No winding assumptions. */
function board(part: SourcePart, side: Side, lips: Lip[]): Front | undefined {
  const w = side.right - side.left;
  const h = side.high - side.low;
  if (!fits(h, BOARD_H) || w < MIN_BOARD_W || w > MAX_BOARD_W || side.area < MIN_FILL * w * h)
    return;
  const { x, y, z } = centre(part, side);
  for (const lip of lips) {
    if (!fits(y - lip.y, CANOPY_DROP)) continue;
    const dx = lip.x - x,
      dz = lip.z - z;
    if (Math.abs(dx * side.tx + dz * side.tz) > TOLERANCE) continue;
    const out = dz * side.tx - dx * side.tz;
    if (!fits(Math.abs(out), SHORT_OVERHANG) && !fits(Math.abs(out), LONG_OVERHANG)) continue;
    const design = designAt({ x, y, z });
    const depth = fits(Math.abs(out), SHORT_OVERHANG) ? SHORT_CANOPY : LONG_CANOPY;
    return {
      x,
      y,
      z,
      tx: side.tx * Math.sign(out),
      tz: side.tz * Math.sign(out),
      design,
      lip,
      depth,
    };
  }
}

/** Split off just the triangles that get lettering. Keep other panels on their original look. */
function labelBoards(
  part: SourcePart,
  lips: Lip[],
  fronts: Front[],
  look: number,
  metal: ShopHardware,
): SourcePart | null {
  const { of, sides } = flatSides(part);
  const boards = sides.map(side => board(part, side, lips));
  if (!boards.some(Boolean)) return null;
  boards.forEach((f, i) => {
    if (!f) return;
    fronts.push(f);
    const side = sides[i]!;
    metal.board(f, side.right - side.left, side.high - side.low);
    metal.ends({ ...f.lip, tx: f.tx, tz: f.tz }, f.lip.width, f.lip.height, f.depth);
  });
  const uv = new Float32Array(of.length * 2);
  const signed: number[] = [],
    plain: number[] = [];
  for (const v of part.indices) {
    const front = boards[of[v]!];
    if (!front) {
      plain.push(v);
      continue;
    }
    const side = sides[of[v]!]!;
    const x = part.positions[v * 3]! - front.x;
    const z = part.positions[v * 3 + 2]! - front.z;
    const u = 0.5 + (x * front.tx + z * front.tz) / (side.right - side.left);
    const t = (side.high - part.positions[v * 3 + 1]!) / (side.high - side.low);
    uv.set(signUv(front.design, u, t), v * 2);
    signed.push(v);
  }
  part.indices = Uint32Array.from(plain);
  return { ...part, look, indices: Uint32Array.from(signed), uv };
}

/** One display can straddle two tiles. Each triangle still spans the full width and height.
 * Use the same lighting seed in both workers without depending on the neighbour being loaded. */
function splitDisplay(f: Side, at: Centre, bounds: PackOptions['bounds']): boolean {
  const half = (f.right - f.left) / 2;
  const dx = Math.abs(f.tx) * half;
  const dz = Math.abs(f.tz) * half;
  return (
    at.x - dx < bounds[0] || at.x + dx > bounds[2] || at.z - dz < bounds[1] || at.z + dz > bounds[3]
  );
}

function matchShop(
  fronts: Front[],
  bounds: PackOptions['bounds'],
  metal: ShopHardware,
  windows?: ShopWindow[],
): MatchPane {
  return (part, side) => {
    const w = side.right - side.left;
    const h = side.high - side.low;
    const door = fits(w, ENTRY_W) && fits(h, ENTRY_H);
    if (
      !door &&
      (w < DISPLAY_MIN_W - TOLERANCE ||
        w > DISPLAY_MAX_W + TOLERANCE ||
        h < DISPLAY_MIN_H - TOLERANCE ||
        h > DISPLAY_MAX_H + TOLERANCE)
    )
      return;
    const at = centre(part, side);
    if (side.area < w * h * MIN_FILL) {
      if (!door && Math.abs(side.area / (w * h) - 0.5) < 0.01 && splitDisplay(side, at, bounds)) {
        const design = designAt(at);
        return { column: SHOP_COLUMN + 2 * design + 1, row: DISPLAY_ROW };
      }
      return;
    }
    for (const f of fronts) {
      if (!fits(f.y - side.low, door ? ENTRY_DROP : DISPLAY_DROP)) continue;
      const x = at.x - f.x,
        z = at.z - f.z;
      if (!fits(Math.abs(x * f.tx + z * f.tz), OPENING_OFFSET) || !fits(x * f.tz - z * f.tx, 0))
        continue;
      const right = x * f.tx + z * f.tz > 0;
      const mount = { x: at.x, y: side.low, z: at.z, tx: f.tx, tz: f.tz };
      if (door) metal.door(mount, w, right);
      else {
        metal.sill(mount, w);
        windows?.push(mount);
      }
      return {
        column: SHOP_COLUMN + 2 * f.design + Number(right),
        row: door ? ENTRY_ROW : DISPLAY_ROW,
      };
    }
  };
}

/** The map owns any supplied artwork. Only unpainted faces in the near tiles need a sheet. */
export function dressWalls(
  parts: SourcePart[],
  looks: PageLook[],
  bounds: PackOptions['bounds'],
  windows?: ShopWindow[],
): SourcePart[] {
  const cases = shopHardware('board');
  const frames = shopHardware('glazing');
  const blanks = parts.filter(p => p.material === 'shop_sign' && !p.uv && !looks[p.look]?.image);
  const lips = blanks.length ? canopies(parts) : [];
  const fronts: Front[] = [];
  for (const part of blanks) {
    const signs = labelBoards(part, lips, fronts, looks.length, cases);
    if (signs) parts.push(signs);
  }
  if (fronts.length)
    looks.push({
      name: 'shop_sign',
      image: SHOP_SHEET,
      colour: [1, 1, 1, 1],
      glow: [0, 0, 0],
      rough: 0.38,
      metal: 0,
    });
  const find = matchShop(fronts, bounds, frames, windows);
  const match: MatchPane = (part, side) => {
    if (looks[part.look]?.image) return;
    const shop = find(part, side);
    if (shop) looks[part.look]!.shopRooms = true;
    return shop;
  };
  const walls = parts.map(part => addWallCoordinates(part, match));
  cases.append(walls, looks);
  frames.append(walls, looks);
  return walls;
}
