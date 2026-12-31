// Selection only on intent. Store the actual strip of support, not an object-wide lock.
import { boxDistance, type CityCollision } from '../city-collision';
import type { FenceThing } from '../fences';
import type { WalkerHeights } from '../onfoot';
import { edgeSeats } from './edge-seats';
import { supportOf, type Support } from './support';

export interface Point {
  x: number;
  z: number;
}
export interface Actor extends Point {
  y: number;
  yaw: number;
}
export interface Ground {
  city: CityCollision;
  floor(x: number, z: number): number;
  wet(x: number, z: number): boolean;
  /** Player intent permits a fall. NPC routes still require a walkable landing. */
  allowDrop?: boolean;
  roof?: WalkerHeights | null;
}
export interface Contact extends Actor {
  source: FenceThing | null;
  support: Support;
  stand: Point;
  feet: Point;
  width: number;
  holds?: () => boolean;
  score: number;
}
const REACH_M = 2,
  MAX_TRIES = 3,
  MAX_LOCAL = 64;
const HIP_INSET_M = 0.16,
  STEP_M = 0.19,
  STAND_OFF_M = 0.43,
  LEVEL_M = 0.12;
const claims = new WeakMap<CityCollision, Set<Contact>>();
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export function floorAt(w: Ground, p: Point, y: number) {
  return w.roof ? (w.roof.floorAt(p.x, p.z, y + LEVEL_M) ?? -Infinity) : w.floor(p.x, p.z);
}
export function clear(w: Ground, p: Point, y: number, r: number, contact?: FenceThing | null) {
  const { city, roof } = w;
  if (roof) return distance(roof.push(p.x, p.z, r, y), p) < 1e-4;
  if (city.collideVehicles(p.x, y, p.z, r).hit) return false;
  return contact
    ? city.contactClear(p.x, p.z, r, contact.box)
    : !city.collideCircle(p.x, p.z, r).hit;
}
// The breakable shelter is one enclosing box (roof, glass and bench). Reserve only
// the board inside it, and require the shelter itself to still be standing.
function housesBench(t: FenceThing, s: Support) {
  return (
    t.kind === 'shelter' &&
    s.key.startsWith('shelter:') &&
    t.minY < s.y &&
    t.maxY > s.y &&
    boxDistance(t.box, s.x, s.z) < 0.15
  );
}
export function stillHere(w: Ground, c: Contact) {
  if (c.holds && !c.holds()) return false;
  if (!c.source) return Math.abs(floorAt(w, c, c.y) - c.y) < LEVEL_M;
  let present = false;
  w.city.thingsNear(c.x, c.z, 0.3, t => {
    if (c.support.key.startsWith('shelter:') ? housesBench(t, c.support) : t === c.source)
      present = true;
  });
  return present;
}
export function release(w: Ground, c: Contact) {
  claims.get(w.city)?.delete(c);
}

export function occupied(city: CityCollision, seat: Contact, stand = seat.stand) {
  const list = claims.get(city);
  if (list)
    for (const other of list) {
      if (other === seat || Math.abs(other.y - seat.y) > 0.5) continue;
      const width = (seat.width + other.width) / 2;
      if (
        distance(seat, other) < width ||
        distance(seat.feet, other.feet) < width ||
        distance(stand, other.stand) < width
      )
        return true;
    }
  return false;
}

export function findSeat(w: Ground, a: Actor, scale: number, r: number) {
  const best: Contact[] = [];
  const width = 0.48 * scale;
  const local: FenceThing[] = [];
  const offer = (s: Support, source: FenceThing | null) => {
    const deck = s.kind === 'deck',
      disk = s.kind === 'disk';
    const h = s.y - a.y;
    if (deck ? Math.abs(h) > LEVEL_M : h < 0.16 * scale || h > 0.72 * scale) return;
    if (s.width < width || s.depth < 0.3 * scale) return;
    if (disk && Math.min(s.width, s.depth) < Math.hypot(width, 0.3 * scale)) return;
    const start = disk ? Math.atan2(s.x - a.x, s.z - a.z) : s.yaw;
    const half = (s.width - width) / 2;
    const sides = deck || s.kind === 'backed' ? 1 : disk ? 4 : 2;
    for (let i = 0; i < sides; i++) {
      const yaw = start + i * ((Math.PI * 2) / sides),
        fx = -Math.sin(yaw),
        fz = -Math.cos(yaw);
      // A disk narrows towards its rim. Fit the full rectangle, not just its centre.
      const radius = Math.min(s.width, s.depth) / 2;
      const front = disk
        ? Math.sqrt(radius * radius - (width / 2) ** 2) - 0.15 * scale
        : s.depth / 2 - HIP_INSET_M * scale;
      const inset = (disk ? radius : s.depth / 2) - front;
      if (inset > 0.4 * scale) continue;
      const mid = disk ? 0 : Math.max(-half, Math.min(half, (a.x - s.x) * -fz + (a.z - s.z) * fx));
      for (let slot = 0; slot < (disk ? 1 : 3); slot++) {
        const u = mid + (slot === 0 ? 0 : slot === 1 ? 1 : -1) * Math.max(0.52, width + 0.04);
        if (Math.abs(u) > half) continue;
        const x = s.x + fx * front - fz * u,
          z = s.z + fz * front + fx * u;
        const d = Math.hypot(a.x - x, a.z - z);
        if (d > REACH_M) continue;
        const at = (m: number) => ({ x: x + fx * m, z: z + fz * m });
        const stand = at(deck ? -0.38 : inset + STAND_OFF_M);
        const facing = (Math.sin(a.yaw) * (a.x - x) + Math.cos(a.yaw) * (a.z - z)) / (d || 1);
        const score =
          distance(a, stand) +
          0.3 * d -
          0.25 * facing +
          (deck ? 0.15 : Math.abs(h - 0.45 * scale) * 2) -
          (s.kind === 'backed' ? 0.55 : 0);
        const seat = {
          x,
          y: s.y,
          z,
          yaw,
          stand,
          feet: at(0.45 * scale),
          width: width + 0.02,
          score,
          support: s,
          source,
        };
        if (
          occupied(w.city, seat) ||
          best.some(b => distance(b, seat) < 0.05 && b.support.key === s.key)
        )
          continue;
        // Leave room for a different support even when the nearest board is blocked.
        let same = 0;
        const second = best.findIndex(b => b.support.key === s.key && ++same === 2);
        if (second >= 0) {
          if (best[second]!.score <= score) continue;
          best.splice(second, 1);
        }
        const j = best.findIndex(
          b => score < b.score || (score === b.score && s.key < b.support.key),
        );
        if (j < 0 && best.length === MAX_TRIES) continue;
        best.splice(j < 0 ? best.length : j, 0, seat);
        if (best.length > MAX_TRIES) best.pop();
      }
    }
  };
  if (w.roof) w.roof.deckEdges?.(a.x, a.z, REACH_M, edge => offer(edge, null));
  else
    w.city.thingsNear?.(a.x, a.z, REACH_M + 1, t => {
      if (local.length >= MAX_LOCAL || boxDistance(t.box, a.x, a.z) > REACH_M + 1) return;
      local.push(t);
      const support = supportOf(t);
      if (support) offer(support, t);
    });
  if (local.length >= MAX_LOCAL) return null;
  function reserve(seat: Contact, route: Point[]) {
    const taken = claims.get(w.city) ?? new Set<Contact>();
    taken.add(seat);
    claims.set(w.city, taken);
    return { seat, route };
  }
  for (const seat of best) {
    const route = approach(w, a, seat, r, local);
    if (route) return reserve(seat, route);
  }
  if (w.roof)
    for (const seat of edgeSeats(w.roof, a, scale, r)) {
      if (occupied(w.city, seat) || !clear(w, seat, seat.y, r) || !clear(w, seat.feet, seat.y, r))
        continue;
      return reserve(seat, []);
    }
  return null;
}

function approach(w: Ground, a: Actor, c: Contact, r: number, local: FenceThing[]) {
  const { stand, source, support: s } = c;
  const deck = s.kind === 'deck';
  const fx = -Math.sin(c.yaw),
    fz = -Math.cos(c.yaw);
  const shelter = s.key.startsWith('shelter:') && local.find(t => housesBench(t, s));
  if (shelter === undefined) return null;
  if (shelter) {
    // Enter from the open front, not through the rear or side glass.
    const forward = (a.x - s.x) * fx + (a.z - s.z) * fz;
    const side = Math.abs((a.x - s.x) * fz - (a.z - s.z) * fx);
    if (forward < 0 || (side > 1.62 - r && forward < 0.96 + r)) return null;
  }
  const level = floorAt(w, stand, a.y);
  if (Math.abs(level - a.y) > 0.3 || (!deck && w.wet(stand.x, stand.z))) return null;
  // Paired contacts reject seams, narrow ledges and steep or uneven foot rests.
  for (const side of [-1, 0, 1]) {
    const dx = fz * side * c.width * 0.42,
      dz = -fx * side * c.width * 0.42;
    const foot = { x: c.feet.x + dx, z: c.feet.z + dz };
    const under = floorAt(w, foot, c.y);
    if (deck) {
      const hip = { x: c.x + dx - fx * 0.1, z: c.z + dz - fz * 0.1 };
      if (Math.abs(floorAt(w, hip, c.y) - c.y) > LEVEL_M || under > c.y - 0.3) return null;
    } else if (Math.abs(under - level) > LEVEL_M) return null;
  }
  const free = (p: Point, radius: number, contact = false) => {
    if (!clear(w, p, level, radius, contact ? source : null)) return false;
    for (const t of local) {
      if (t === shelter || (t === source && contact)) continue;
      if (t.maxY < level + 0.05 || t.minY > level + 2) continue;
      if (boxDistance(t.box, p.x, p.z) < radius) return false;
    }
    return true;
  };
  if (!free(c, c.width / 2, true) || !free(c.feet, c.width / 2, true) || !free(stand, r))
    return null;
  function leg(from: Point, to: Point, contact = false) {
    const n = Math.ceil(distance(from, to) / STEP_M);
    let previous = floorAt(w, from, a.y);
    for (let i = 1; i <= n; i++) {
      const p = { x: from.x + ((to.x - from.x) * i) / n, z: from.z + ((to.z - from.z) * i) / n };
      const y = floorAt(w, p, a.y);
      if (
        !Number.isFinite(y) ||
        Math.abs(y - previous) > LEVEL_M ||
        Math.abs(y - a.y) > 0.35 ||
        (!w.roof && w.wet(p.x, p.z)) ||
        !free(p, r, contact)
      )
        return false;
      previous = y;
    }
    return true;
  }
  // Street walking ignores low furniture. Somebody already against the front board can
  // take a short step out to turn, but never cut through the back or another obstacle.
  if (
    source &&
    !deck &&
    (a.x - c.x) * fx + (a.z - c.z) * fz >= 0 &&
    distance(a, stand) < r + 0.1 &&
    leg(a, stand, true)
  )
    return [stand];
  if (leg(a, stand)) return [stand];
  if (deck) return null;
  // Walk round the nearest end instead of cutting through the backrest.
  const side = (a.x - s.x) * -fz + (a.z - s.z) * fx >= 0 ? 1 : -1;
  for (const sign of [side, -side]) {
    const u = sign * (s.width / 2 + r + 0.08),
      v = s.depth / 2 + STAND_OFF_M;
    const end = { x: s.x - fz * u, z: s.z + fx * u };
    const front = { x: end.x + fx * v, z: end.z + fz * v };
    const back = { x: end.x - fx * v, z: end.z - fz * v };
    if (distance(a, back) + distance(back, front) + distance(front, stand) > 5) continue;
    if (leg(a, back) && leg(back, front) && leg(front, stand)) return [back, front, stand];
  }
  return null;
}
