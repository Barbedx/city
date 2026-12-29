// Editor point and box picks share the current footprint array until a session edit
// replaces it. The grid only narrows the search. Visibility and exact tests stay live.
import type { Pt, Quad } from './geometry';
import { bounds } from './polygon';

const CELL_M = 64;
// Large drags use a scan. Oversized or invalid footprints take no grid space.
const MAX_CELLS = 256;
type Grid = { cells: Map<string, number[]>; large: number[] };
const indexes = new WeakMap<readonly Quad[], Grid>();

function range(minX: number, minZ: number, maxX: number, maxZ: number) {
  const x0 = Math.floor(minX / CELL_M),
    x1 = Math.floor(maxX / CELL_M);
  const z0 = Math.floor(minZ / CELL_M),
    z1 = Math.floor(maxZ / CELL_M);
  if (![x0, x1, z0, z1].every(Number.isSafeInteger) || (x1 - x0 + 1) * (z1 - z0 + 1) > MAX_CELLS)
    return null;
  return { x0, x1, z0, z1 };
}

function indexFootprints(quads: readonly Quad[]): Grid {
  const cells = new Map<string, number[]>();
  const large: number[] = [];
  quads.forEach((quad, i) => {
    const { minX, minZ, maxX, maxZ } = bounds(quad);
    const box = range(minX, minZ, maxX, maxZ);
    if (!box) {
      large.push(i);
      return;
    }
    for (let x = box.x0; x <= box.x1; x++)
      for (let z = box.z0; z <= box.z1; z++) {
        const key = `${x},${z}`;
        const list = cells.get(key);
        if (list) list.push(i);
        else cells.set(key, [i]);
      }
  });
  const grid = { cells, large };
  indexes.set(quads, grid);
  return grid;
}

/** Preserve package order for overlapping targets and the primary selection of a box. */
export function buildingCandidates(quads: readonly Quad[], a: Pt, b: Pt = a): Iterable<number> {
  const box = range(
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
  );
  if (!box) return quads.keys();
  const { cells, large } = indexes.get(quads) ?? indexFootprints(quads);
  if (!large.length && box.x0 === box.x1 && box.z0 === box.z1)
    return cells.get(`${box.x0},${box.z0}`) ?? [];
  const found = new Set(large);
  for (let x = box.x0; x <= box.x1; x++)
    for (let z = box.z0; z <= box.z1; z++)
      for (const i of cells.get(`${x},${z}`) ?? []) found.add(i);
  return [...found].sort((a, b) => a - b);
}
