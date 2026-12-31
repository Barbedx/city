// The edges in reach of somebody who looks at them: tops of fences and eaves of flat roofs.
// Those of slopes, sheds and cars are in climb-slopes.ts.
import { boxDistance, type GroundBox } from '../city-collision';
import type { Roofs } from '../climb-world';
import { blocksPeople, type FenceThing } from '../fences';
import type { TopBody } from '../tops';
import type { Ground } from './seats';
import type { Body } from './sit';

/** An edge to climb: its nearest point, the unit normal towards the outside, its height. */
export interface Edge {
  x: number;
  z: number;
  nx: number;
  nz: number;
  top: number;
  /** From the edge to the outer side: half the thickness of a fence, the lean of a car. */
  half: number;
  /** Behind it lies a slope or the uneven top of a thing. */
  rough?: boolean;
  body?: TopBody;
  panel: FenceThing | null;
  /** Everything drawn that makes up the fence here: boards, plinth, posts, a gate. */
  layers: GroundBox[];
}
const THICKEST_M = 0.5;
/** Another layer of the same fence runs along it (cosine), this near to its middle, m. */
const ALONG_COS = 0.98;
export const LAYER_M = 0.35;
/** From the body to the edge, m; and how squarely one must face it. */
export const REACH_M = 1.3;
export const FACING_COS = 0.6;
/** The body keeps this much from the wall. */
export const GAP_M = 0.03;

/** Whole panels only: a fence without a drawn one has no known height. */
export function fences(w: Ground, a: Body, r: number, dx: number, dz: number): Edge[] {
  const found: Edge[] = [];
  w.city.thingsNear(a.x, a.z, REACH_M + r, t => {
    const b = t.box;
    if (!blocksPeople(t) || b.hv * 2 > THICKEST_M || b.hu < r + GAP_M) return;
    const v = (a.x - b.cx) * b.vx + (a.z - b.cz) * b.vz;
    const side = v < 0 ? -1 : 1;
    const nx = b.vx * side;
    const nz = b.vz * side;
    if (Math.abs(v) < b.hv || -(nx * dx + nz * dz) < FACING_COS) return;
    // Where the look meets it, clear of the posts at both ends.
    const along = (Math.abs(v) / -(nx * dx + nz * dz)) * (dx * b.ux + dz * b.uz);
    const room = b.hu - r - GAP_M;
    const u = (a.x - b.cx) * b.ux + (a.z - b.cz) * b.uz + along;
    if (Math.abs(u) > b.hu + 0.1) return;
    const at = Math.max(-room, Math.min(room, u));
    found.push({
      x: b.cx + b.ux * at,
      z: b.cz + b.uz * at,
      nx,
      nz,
      top: t.maxY,
      half: b.hv,
      panel: t,
      layers: [b],
    });
  });
  for (const e of found) addLayers(w, e, r);
  return found;
}

/** Does this box run along the fence at the edge, as one more layer of it? */
const alongside = (e: Edge, b: GroundBox): boolean =>
  Math.abs(b.vx * e.nx + b.vz * e.nz) > ALONG_COS &&
  Math.abs((b.cx - e.x) * e.nx + (b.cz - e.z) * e.nz) < LAYER_M;

/** The hands take the highest layer and the body keeps clear of the thickest. */
function addLayers(w: Ground, e: Edge, r: number): void {
  w.city.thingsNear(e.x, e.z, r, t => {
    const b = t.box;
    if (!blocksPeople(t) || b === e.panel!.box || boxDistance(b, e.x, e.z) >= r) return;
    const post = Math.max(b.hu, b.hv) < LAYER_M;
    if (!post && (!alongside(e, b) || b.hv * 2 > THICKEST_M)) return;
    e.layers.push(b);
    e.top = Math.max(e.top, t.maxY);
    const aside = Math.abs((b.cx - e.x) * e.nx + (b.cz - e.z) * e.nz);
    const wide =
      b.hu * Math.abs(b.ux * e.nx + b.uz * e.nz) + b.hv * Math.abs(b.vx * e.nx + b.vz * e.nz);
    e.half = Math.max(e.half, aside + wide);
  });
}

/** The edges of flat roofs; `out`: the look goes off the roof instead of at its wall. */
export function eaves(
  roofs: Roofs,
  a: Body,
  r: number,
  dx: number,
  dz: number,
  out: boolean,
): Edge[] {
  const found: Edge[] = [];
  roofs.deckEdges?.(a.x, a.z, REACH_M + r, e => {
    const nx = -Math.sin(e.yaw);
    const nz = -Math.cos(e.yaw);
    const look = (nx * dx + nz * dz) * (out ? 1 : -1);
    if (look < FACING_COS || e.width / 2 < r + GAP_M) return;
    const mx = e.x + (nx * e.depth) / 2;
    const mz = e.z + (nz * e.depth) / 2;
    const away = ((a.x - mx) * nx + (a.z - mz) * nz) * (out ? -1 : 1);
    if (away < -0.1) return;
    const u = (a.x - mx) * nz - (a.z - mz) * nx + (away / look) * (dx * nz - dz * nx);
    const room = e.width / 2 - r - GAP_M;
    if (Math.abs(u) > e.width / 2 + 0.1) return;
    const at = Math.max(-room, Math.min(room, u));
    const top = e.y + (e.rim ?? 0);
    found.push({ x: mx + nz * at, z: mz - nx * at, nx, nz, top, half: 0, panel: null, layers: [] });
  });
  return found;
}

/** A car that has rolled this far is no longer where it was climbed. */
const ROLLED_M = 0.05;
/** Bodies are described anew on every look, so the car or thing is found again by its place. */
export function stays(roofs: Roofs, { shape, x, z }: TopBody): boolean {
  let found = false;
  roofs.bodies?.(x, z, 0, now => {
    found ||= now.shape === shape && !now.moving && Math.hypot(now.x - x, now.z - z) < ROLLED_M;
  });
  return found;
}
