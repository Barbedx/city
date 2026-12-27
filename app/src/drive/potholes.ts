// Where the potholes of dirt roads, the deep puddles and the broken places of asphalt lie: a fixed
// function of the place, so what is drawn and what grips the wheels are the same spots. Pure.
import { buildCarriagewayIndex } from '../render/carriageway-index';
import { collectCarriageways } from '../render/pedestrian-surface';
import { readBridges } from '../traffic/bridge-height';
import type { DriveSurface } from './drive';
import type { Bump } from './speed-bumps';
import type { SurfaceKind } from './surface-kind';

export interface Spot {
  x: number;
  z: number;
  /** m */
  radius: number;
  /** A hole that can hold a wheel; otherwise a puddle on a hard road. */
  hole: boolean;
}

/** One candidate in every square of this side, m. */
export const SPOT_CELL_M = 6;
const HOLE_SHARE = 0.14;
const PUDDLE_SHARE = 0.06;

/** 0..1, the same on every run. */
function dice(cx: number, cz: number, salt: number): number {
  let h = Math.imul(cx | 0, 374761393) ^ Math.imul(cz | 0, 668265263) ^ Math.imul(salt, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The spot of the square (cx, cz), if the ground there can have one. */
export function spotInCell(
  cx: number,
  cz: number,
  kindAt: (x: number, z: number) => SurfaceKind,
): Spot | null {
  const roll = dice(cx, cz, 1);
  if (roll >= HOLE_SHARE) return null;
  const x = (cx + 0.2 + 0.6 * dice(cx, cz, 2)) * SPOT_CELL_M;
  const z = (cz + 0.2 + 0.6 * dice(cx, cz, 3)) * SPOT_CELL_M;
  const kind = kindAt(x, z);
  if (kind === 'dirt' || kind === 'gravel')
    return { x, z, radius: 0.8 + 0.5 * dice(cx, cz, 4), hole: true };
  if (kind === 'asphalt' && roll < PUDDLE_SHARE)
    return { x, z, radius: 1 + dice(cx, cz, 4), hole: false };
  return null;
}

/** The spot a car at (x, z) stands in; `reach`: half the track of its wheels, m. */
export function spotAt(
  x: number,
  z: number,
  kindAt: (x: number, z: number) => SurfaceKind,
  reach = 0.6,
): Spot | null {
  const spot = spotInCell(Math.floor(x / SPOT_CELL_M), Math.floor(z / SPOT_CELL_M), kindAt);
  return spot && Math.hypot(spot.x - x, spot.z - z) <= spot.radius + reach ? spot : null;
}

/** A hole broken in the asphalt of a street. */
export interface RoadHole {
  x: number;
  z: number;
  /** m */
  radius: number;
  /** m */
  depth: number;
}

export interface RoadHoles {
  /** The hole of the square (cx, cz) of `SPOT_CELL_M`. */
  inCell(cx: number, cz: number): RoadHole | null;
  /** How deep a wheel at (x, z) stands in one, m; 0 on whole asphalt. */
  depthAt(x: number, z: number): number;
}

export const DEEPEST_HOLE_M = 0.14;
const SHALLOWEST_HOLE_M = 0.05;
const ROAD_HOLE_MIN_RADIUS_M = 0.35;
const ROAD_HOLE_RADIUS_SPAN_M = 0.4;
/** Holes on a kilometre of street, the town over. More of them means more neglected stretches. */
export const HOLES_PER_KM = 28;
/** Squares of `SPOT_CELL_M` that the driven lanes of a kilometre take, measured on the town. */
const SQUARES_PER_KM = 130;
/** Squares with a hole on a tolerable stretch of the street and on a neglected one. */
const FAIR_SHARE = 0.05;
const BAD_SHARE = 0.6;
/** A stretch, m, and how many of them are neglected. */
const STRETCH_M = 48;
const BAD_STRETCHES = (HOLES_PER_KM / SQUARES_PER_KM - FAIR_SHARE) / (BAD_SHARE - FAIR_SHARE);
/** Holes lie where the wheels go: this near the centreline and off the kerb, m. */
const DRIVEN_HALF_WIDTH_M = 3.2;
const KERB_ROOM_M = 0.7;
/** Whole asphalt round speed bumps and raised crossings, m. */
const BUMP_ROOM_M = 1.5;
/** Whole asphalt round the place where the game begins, m. */
const START_ROOM_M = 80;

export function createRoadHoles(
  surface: DriveSurface,
  tables: readonly Bump[],
  kindAt: (x: number, z: number) => SurfaceKind | null,
): RoadHoles {
  const driven = buildCarriagewayIndex(
    collectCarriageways(surface).map(road => ({
      ...road,
      halfWidth: Math.min(road.halfWidth - KERB_ROOM_M, DRIVEN_HALF_WIDTH_M),
    })),
  );
  const deckAt = readBridges(surface.bridges).heightAt;
  const bumps = [
    ...(surface.bumps ?? []).map(([x, z, reach, half]) => ({
      x: x!,
      z: z!,
      reach: reach! + half!,
    })),
    ...tables.map(({ x, z, reach, half }) => ({ x, z, reach: reach + half })),
  ];
  const inCell = (cx: number, cz: number): RoadHole | null => {
    const stretch = SPOT_CELL_M / STRETCH_M;
    const bad = dice(Math.floor(cx * stretch), Math.floor(cz * stretch), 5) < BAD_STRETCHES;
    if (dice(cx, cz, 6) >= (bad ? BAD_SHARE : FAIR_SHARE)) return null;
    const x = (cx + 0.2 + 0.6 * dice(cx, cz, 7)) * SPOT_CELL_M;
    const z = (cz + 0.2 + 0.6 * dice(cx, cz, 8)) * SPOT_CELL_M;
    if (!driven(x, z) || kindAt(x, z) !== 'asphalt' || deckAt(x, z) !== null) return null;
    if (Math.hypot(surface.spawn.x - x, surface.spawn.z - z) < START_ROOM_M) return null;
    if (bumps.some(b => Math.hypot(b.x - x, b.z - z) < b.reach + BUMP_ROOM_M)) return null;
    return {
      x,
      z,
      radius: ROAD_HOLE_MIN_RADIUS_M + ROAD_HOLE_RADIUS_SPAN_M * dice(cx, cz, 9),
      depth: SHALLOWEST_HOLE_M + (DEEPEST_HOLE_M - SHALLOWEST_HOLE_M) * dice(cx, cz, 10),
    };
  };
  return {
    inCell,
    // A hole never reaches out of its square, so one square answers.
    depthAt(x, z) {
      const hole = inCell(Math.floor(x / SPOT_CELL_M), Math.floor(z / SPOT_CELL_M));
      return hole && Math.hypot(hole.x - x, hole.z - z) <= hole.radius ? hole.depth : 0;
    },
  };
}
