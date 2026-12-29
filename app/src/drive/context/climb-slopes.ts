// The edges of what is not level: eaves of pitched roofs as they are drawn, sides of sheds and cars.
import type { Roofs } from '../climb-world';
import { facesOf, topOf } from '../tops';
import { FACING_COS, GAP_M, REACH_M, type Edge } from './climb-edges';
import type { Body } from './sit';

/** Somebody at a wall stands under the eaves: they are looked for from behind the body, m. */
const BEHIND_M = 0.9;
const STEP_M = 0.08;
/** The line of an eave is taken from two more looks this far to the sides, m. */
const ASIDE_M = 0.25;
/** The hands take the edge where it comes this near to its highest part, m. */
const RIM_M = 0.12;
const FINE_M = 0.05;
/** A heap begins this low at its side, and is looked at as deep as this, m. */
const LOW_M = 0.6;
const WIDE_RIM_M = 0.45;
/** Under overhanging sides one may stand this deep, m. */
const UNDER_M = 0.5;
/** Where a door post or a windscreen is in the way, the hands go a little to the side, m. */
const ASIDES_M = [0, 0.3, -0.3, 0.6, -0.6];

type Look = readonly [dx: number, dz: number];

/** Way along a look to the place where the roof begins, or ends for `out`; null = nowhere. */
function brink(
  top: (x: number, z: number) => number | null,
  x: number,
  z: number,
  [dx, dz]: Look,
  out: boolean,
  from: number,
  to: number,
): number | null {
  const has = (s: number): boolean => top(x + dx * s, z + dz * s) !== null;
  if (has(from) !== out) return null;
  for (let s = from + STEP_M; s <= to; s += STEP_M) {
    if (has(s) === out) continue;
    let [low, high] = [s - STEP_M, s];
    for (let i = 0; i < 5; i++) {
      const middle = (low + high) / 2;
      if (has(middle) === out) low = middle;
      else high = middle;
    }
    return out ? low : high;
  }
  return null;
}

/** The eave ahead of the look. `limit`: what lies higher does not count, m above the sea. */
export function slopes(
  roofs: Roofs,
  a: Body,
  r: number,
  dx: number,
  dz: number,
  out: boolean,
  limit: number,
): Edge[] {
  // Cars and things have sides of their own.
  const top = (x: number, z: number): number | null => {
    const roof = roofs.roofAt(x, z, limit);
    // A roof whose shape nobody knows is only a box.
    if (!roof || !(roof.drawn || roof.flat)) return null;
    const y = roof.top;
    if (y < a.y + (out ? -1.2 : 0.5)) return null;
    let body = false;
    roofs.bodies?.(x, z, 0, b => {
      body ||= topOf(b, x, z) === y;
    });
    return body ? null : y;
  };
  const look = [dx, dz] as const;
  const [from, to] = [out ? 0 : -BEHIND_M, REACH_M + r];
  const s = brink(top, a.x, a.z, look, out, from, to);
  if (s === null) return [];
  const x = a.x + dx * s;
  const z = a.z + dz * s;
  const sides = [-ASIDE_M, ASIDE_M].map(aside => {
    const at = brink(top, a.x - dz * aside, a.z + dx * aside, look, out, from, to + ASIDE_M);
    return at === null || Math.abs(at - s) > ASIDE_M * 2 ? null : ([aside, at] as const);
  });
  const known = [sides[0] ?? ([0, s] as const), sides[1] ?? ([0, s] as const)] as const;
  const wide = known[1][0] - known[0][0];
  const lean = wide > 0 ? (known[1][1] - known[0][1]) / wide : 0;
  // Along the look the edge runs away by `lean` per metre to the side.
  const length = Math.hypot(1, lean) * (out ? 1 : -1);
  const nx = (dx + dz * lean) / length;
  const nz = (dz - dx * lean) / length;
  if ((nx * dx + nz * dz) * (out ? 1 : -1) < FACING_COS) return [];
  const y = top(x - nx * 0.02, z - nz * 0.02);
  if (y === null) return [];
  return [{ x, z, nx, nz, top: y, half: 0, rough: true, panel: null, layers: [] }];
}

/** The sides of the sheds and cars in reach, seen from outside or, for `out`, from their top. */
export function sides(
  roofs: Roofs,
  a: Body,
  r: number,
  dx: number,
  dz: number,
  out: boolean,
): Edge[] {
  const found: Edge[] = [];
  roofs.bodies?.(a.x, a.z, REACH_M + r, body => {
    if (body.moving) return;
    if (out) {
      const under = topOf(body, a.x, a.z);
      if (under === null || Math.abs(under - a.y) > 0.2) return;
    }
    for (const { x, z, nx, nz, half } of facesOf(body)) {
      const look = (nx * dx + nz * dz) * (out ? 1 : -1);
      if (look < FACING_COS) continue;
      const away = ((a.x - x) * nx + (a.z - z) * nz) * (out ? -1 : 1);
      if (away < (out ? 0 : -UNDER_M)) continue;
      const u = (a.x - x) * nz - (a.z - z) * nx + (away / look) * (dx * nz - dz * nx);
      if (Math.abs(u) > half + 0.1) continue;
      const most = Math.max(0, half - r - GAP_M);
      let last = NaN;
      for (const aside of ASIDES_M) {
        const at = Math.max(-most, Math.min(most, u + aside));
        if (at === last) continue;
        last = at;
        const ex = x + nz * at;
        const ez = z - nx * at;
        const topIn = (deep: number): number =>
          topOf(body, ex - nx * deep, ez - nz * deep) ?? -Infinity;
        let top = -Infinity;
        for (
          let deep = FINE_M;
          deep <= body.rimM || (top < a.y + LOW_M && deep <= WIDE_RIM_M);
          deep += FINE_M
        )
          top = Math.max(top, topIn(deep));
        if (top === -Infinity) continue;
        let lean = 0;
        while (topIn(lean + FINE_M) < top - RIM_M) lean += FINE_M;
        found.push({
          x: ex - nx * lean,
          z: ez - nz * lean,
          nx,
          nz,
          top,
          half: lean,
          rough: true,
          body,
          panel: null,
          layers: [],
        });
      }
    }
  });
  return found;
}
