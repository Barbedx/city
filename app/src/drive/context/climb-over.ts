// Over a fence, up onto a low roof, a shed or a car and back down from it. Not a list of models:
// whatever is low enough and has room for two feet can be climbed. Pure, for the player and officers.
import { boxDistance } from '../city-collision';
import type { Roofs } from '../climb-world';
import { PERSON_HEIGHT } from '../impact-geometry';
import { eaves, fences, GAP_M, LAYER_M, REACH_M, type Edge } from './climb-edges';
import { climbPath, type Spot } from './climb-path';
import { sides, slopes } from './climb-slopes';
import type { TopBody } from '../tops';
import type { Ground } from './seats';
import type { Body, Plan } from './sit';

export type ClimbWay = 'over' | 'up' | 'down';
/** Why not: too high, too steep, no room to stand, something in the way. */
export type ClimbBar = 'high' | 'steep' | 'small' | 'blocked';

/** What the body shows on the way: where the edge is and how much of the climb is in the pose. */
export interface Climbing {
  x: number;
  y: number;
  z: number;
  /** Share of the hands on the edge and of the legs on the wall, 0..1. */
  grip: number;
  /** Metres climbed: the legs step by it. */
  rise: number;
}
export interface ClimbPlan extends Plan {
  kind: 'climb';
  way: ClimbWay;
  facing: number;
  /** Feet on the ground on the way to the edge. */
  walking(): boolean;
}
/** What stands in front of somebody who can not climb it. */
export interface ClimbRefusal {
  bar: ClimbBar;
  /** Height of the edge over the feet, m. */
  height: number;
  x: number;
  z: number;
}

/** Highest fence and roof for somebody of `scale` 1 = a grown person of 1.7 m. */
export const fenceLimit = (scale: number): number => 1.9 + 0.7 * scale;
export const roofLimit = (scale: number): number => 3.3 + 0.6 * scale;
const LEAST_M = { over: 0.4, up: 0.6, down: 1 } as const;
/** Standing room behind the edge; a slope or a car may have it nearer or farther in. */
const DECK_IN_M = 0.6;
const ROUGH_IN_M = [0.6, 0.42, 0.85] as const;
const LEVEL_M = 0.15;
/** Two feet on something uneven: half their room, and how much it may rise in it (about 45°). */
const FEET_M = 0.24;
const FEET_RISE_M = 0.27;
const LAND_M = 0.25;
const MOST_SLOPE_M = 0.4;
/** While the body moves in over the edge its feet may be this much below it: the knees are up. */
const KNEES_M = 0.25;
/** Neighbouring walls stand out by a few centimetres. */
const WALL_SHARE = 0.8;
/** The body has left the wall this far for the edge: what it touches from now on is what it climbs. */
const STARTED_M = 0.005;
/** A car that has rolled this far is no longer where it was climbed. */
const ROLLED_M = 0.05;
/** Eaves this far over the reach are told as too high, not overlooked. */
const TOLD_M = 40;

type Try = [ClimbWay, Edge];

function edgesAhead(
  w: Ground,
  roofs: Roofs | null,
  a: Body,
  scale: number,
  r: number,
  dx: number,
  dz: number,
): Try[] {
  const tries: Try[] = [];
  const add = (way: ClimbWay, edges: Edge[]): void => {
    for (const e of edges)
      if (Math.hypot(e.x - a.x, e.z - a.z) <= REACH_M + r + e.half) tries.push([way, e]);
  };
  // From a roof, fences in the street are out of reach.
  if (!w.roof) add('over', fences(w, a, r, dx, dz));
  if (roofs) {
    add('up', eaves(roofs, a, r, dx, dz, false));
    add('up', sides(roofs, a, r, dx, dz, false));
    add('up', slopes(roofs, a, r, dx, dz, false, a.y + roofLimit(scale) + MOST_SLOPE_M));
    if (w.roof) {
      add('down', eaves(roofs, a, r, dx, dz, true));
      add('down', sides(roofs, a, r, dx, dz, true));
      add('down', slopes(roofs, a, r, dx, dz, true, a.y + MOST_SLOPE_M));
    }
  }
  const far = ([, e]: Try): number => Math.hypot(e.x - a.x, e.z - a.z);
  return tries.sort((p, q) => far(p) - far(q));
}

/** Finds the edge in front of somebody who looks along (dx, dz); null when there is no way. */
export function climbOver(
  w: Ground,
  roofs: Roofs | null,
  a: Body,
  scale: number,
  r: number,
  dx: number,
  dz: number,
): ClimbPlan | null {
  for (const [way, e] of edgesAhead(w, roofs, a, scale, r, dx, dz)) {
    const plan = planFor(w, roofs, a, scale, r, way, e);
    if (plan && typeof plan === 'object') return plan;
  }
  return null;
}

/** What keeps somebody here from climbing; null when nothing is there to climb. */
export function climbRefusal(
  w: Ground,
  roofs: Roofs | null,
  a: Body,
  scale: number,
  r: number,
  dx: number,
  dz: number,
): ClimbRefusal | null {
  const tries = edgesAhead(w, roofs, a, scale, r, dx, dz);
  if (roofs && !w.roof)
    for (const e of slopes(roofs, a, r, dx, dz, false, a.y + TOLD_M)) tries.push(['up', e]);
  for (const [way, e] of tries) {
    const bar = planFor(w, roofs, a, scale, r, way, e);
    if (typeof bar === 'string') return { bar, height: Math.abs(e.top - a.y), x: e.x, z: e.z };
  }
  if (!roofs || w.roof) return null;
  // A plain wall: the roof over it says how high it is.
  for (let s = r; s <= REACH_M + r; s += 0.15) {
    const x = a.x + dx * s;
    const z = a.z + dz * s;
    const top = roofs.roofAt(x, z)?.top ?? -Infinity;
    if (top > a.y + roofLimit(scale)) return { bar: 'high', height: top - a.y, x, z };
  }
  return null;
}

/** The plan, why there is none, or null where nothing worth a word is. */
function planFor(
  w: Ground,
  roofs: Roofs | null,
  a: Body,
  scale: number,
  r: number,
  way: ClimbWay,
  e: Edge,
): ClimbPlan | ClimbBar | null {
  const { city } = w;
  const beside = (out: number): { x: number; z: number } => ({
    x: e.x + e.nx * out,
    z: e.z + e.nz * out,
  });
  const foot = beside(e.half + r + GAP_M);
  const land = beside(-(e.half + r + GAP_M + LAND_M));
  const bounds = city.bounds();
  for (const p of [foot, land])
    if (p.x < bounds.minX + 1 || p.x > bounds.maxX - 1) return null;
    else if (p.z < bounds.minZ + 1 || p.z > bounds.maxZ - 1) return null;

  // What the feet stand on below the edge: the street, or a lower roof.
  const lower = w.roof && roofs ? (roofs.roofAt(foot.x, foot.z, e.top - 0.3)?.top ?? null) : null;
  const street = w.floor(foot.x, foot.z);
  const onRoof = lower !== null && lower > street;
  const base = onRoof ? lower : street;
  const height = e.top - base;
  const most = way === 'over' ? fenceLimit(scale) : roofLimit(scale) + (way === 'down' ? 0.3 : 0);
  // NaN is no height either.
  if (!(height >= LEAST_M[way])) return null;
  if (height > most) return 'high';
  if (way !== 'down' && Math.abs(base - a.y) > MOST_SLOPE_M) return null;
  if (!onRoof && w.wet(foot.x, foot.z)) return 'blocked';

  const thin = r * WALL_SHARE;
  const still = (p: { x: number; z: number }, at: { x: number; z: number }): boolean =>
    Math.hypot(p.x - at.x, p.z - at.z) < 1e-4;
  /** Room for the body at a height outside the edge. */
  const free = ({ x, y, z }: Spot): boolean => {
    // Beside a wall one may stand on a car.
    if (!onRoof && city.collideVehicles(x, y, z, thin).hit) return false;
    let hit = false;
    city.thingsNear(x, z, thin, t => {
      if (e.layers.includes(t.box) || t.maxY <= y + 0.05 || t.minY >= y + PERSON_HEIGHT * scale)
        return;
      if (t.kind !== 'support' && boxDistance(t.box, x, z) < thin) hit = true;
    });
    if (hit) return false;
    if (e.panel) return city.wallsClear(x, z, thin, e.panel.box, LAYER_M);
    const at = { x, z };
    if (roofs && !still(roofs.walkPush(x, z, thin, y), at)) return false;
    return onRoof || !city.collideCircle(x, z, thin).hit;
  };

  const startY = a.y;
  let endY = base;
  let deck = beside(way === 'over' ? 0 : -DECK_IN_M);
  if (way === 'over') {
    endY = w.floor(land.x, land.z);
    if (e.top - endY > most + MOST_SLOPE_M) return 'high';
    if (w.wet(land.x, land.z)) return 'blocked';
    const level = (x: number, z: number): boolean =>
      Math.abs(w.floor(land.x + x, land.z + z) - endY) <= MOST_SLOPE_M;
    if (!level(r, 0) || !level(-r, 0) || !level(0, r) || !level(0, -r)) return 'blocked';
    if (!city.contactClear(land.x, land.z, r, e.panel!.box)) return 'blocked';
  } else {
    const place = e.rough ? roughDeck(roofs!, e, r) : flatDeck(roofs!, e, r, deck);
    if (typeof place === 'string') return place;
    deck = place;
    endY = place.y;
    if (way === 'down' && !e.rough && Math.abs(a.y - endY) > LEVEL_M) return null;
  }

  const inside = (p: Spot): number => (e.x - p.x) * e.nx + (e.z - p.z) * e.nz + e.half;
  const safe = (p: Spot): boolean => {
    // Over the deck itself the roof was looked at already, and from the middle of a big roof to
    // its edge there is only deck. Lower than that one stands under the eaves.
    const up = p.y >= e.top - KNEES_M || (way === 'down' && p.y >= Math.min(startY, endY) - 0.01);
    return (!e.panel && up && inside(p) > -r - GAP_M + STARTED_M) || free(p);
  };
  return (
    climbPath(a, {
      way,
      edge: e,
      scale,
      foot: { ...foot, y: base },
      deck: { ...deck, y: endY },
      land: { ...land, y: endY },
      ...(e.rough && {
        ground: (x, z) => roofs!.roofAt(x, z, e.top + FEET_RISE_M * 4)?.top ?? null,
      }),
      safe,
      holds: () => (!e.body || stays(roofs!, e.body)) && (!e.panel || standing(w, e)),
    }) ?? 'blocked'
  );
}

/** The whole footprint stands on one level deck with nothing on it. */
function flatDeck(
  roofs: Roofs,
  e: Edge,
  r: number,
  deck: { x: number; z: number },
): Spot | ClimbBar {
  const level = roofs.roofAt(deck.x, deck.z);
  if (!level?.flat || level.top > e.top + 0.01 || level.top < e.top - 0.6) return 'small';
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const x = deck.x + Math.cos(angle) * r;
    const z = deck.z + Math.sin(angle) * r;
    if (Math.abs((roofs.roofAt(x, z)?.top ?? -Infinity) - level.top) > LEVEL_M) return 'small';
  }
  const at = roofs.walkPush(deck.x, deck.z, r, level.top);
  return Math.hypot(at.x - deck.x, at.z - deck.z) < 1e-4 ? { ...deck, y: level.top } : 'blocked';
}

/** Room for two feet on a slope, a bonnet or the roof of a shed. */
function roughDeck(roofs: Roofs, e: Edge, r: number): Spot | ClimbBar {
  let bar: ClimbBar = 'small';
  const limit = e.top + ROUGH_IN_M.at(-1)! + LEVEL_M;
  for (const deep of ROUGH_IN_M) {
    const x = e.x - e.nx * Math.max(FEET_M, deep - e.half);
    const z = e.z - e.nz * Math.max(FEET_M, deep - e.half);
    const y = roofs.roofAt(x, z, limit)?.top;
    if (y === undefined || y < e.top - 0.6) continue;
    let [least, most] = [y, y];
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const top =
        roofs.roofAt(x + Math.cos(angle) * FEET_M, z + Math.sin(angle) * FEET_M, limit)?.top ??
        -Infinity;
      least = Math.min(least, top);
      most = Math.max(most, top);
    }
    if (most > y + FEET_RISE_M) bar = 'steep';
    if (most > y + FEET_RISE_M || least < y - FEET_RISE_M) continue;
    const at = roofs.walkPush(x, z, r * WALL_SHARE, y);
    if (Math.hypot(at.x - x, at.z - z) < 1e-4) return { x, y, z };
    bar = 'blocked';
  }
  return bar;
}

/** Bodies are described anew on every look, so the car or thing is found again by its place. */
function stays(roofs: Roofs, { shape, x, z }: TopBody): boolean {
  let found = false;
  roofs.bodies?.(x, z, 0, now => {
    found ||= now.shape === shape && !now.moving && Math.hypot(now.x - x, now.z - z) < ROLLED_M;
  });
  return found;
}

function standing(w: Ground, { panel, x, z }: Edge): boolean {
  let found = false;
  w.city.thingsNear(x, z, 0.3, t => {
    found ||= t === panel || t.box === panel!.box;
  });
  return found;
}
