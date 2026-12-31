// A deliberate pull-up ends on the lip. Normal walking (including a fall) takes
// over from there; nobody else gets a hole through the panel in the meantime.
import { boxDistance } from '../city-collision';
import { fenceRib, type FenceThing } from '../fences';
import { PERSON_HEIGHT } from '../impact-geometry';
import type { WalkerHeights } from '../onfoot';
import type { Ground } from './seats';
import type { Body, Plan } from './sit';

export interface MantlePose {
  phase: number;
  /** Hand contact relative to the feet, in metres. */
  up: number;
  forward: number;
}
const LIMIT_M = 2,
  REACH_M = 1.3,
  STEP_M = 0.1,
  MIN_FACE_COS = 0.6;
const STAND_INSET_M = 0.34,
  TOUCH_M = 0.015;
const smooth = (t: number, a: number, b: number) => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
interface Lip {
  thing: FenceThing;
  dx: number;
  dz: number;
  gap: number;
  inset: number;
}
// Static bank fences report the lower end of the slope. Measure the rib at
// the hands instead. The nearby source is a broad phase, so filter by distance.
function lipHeight(w: Ground, thing: FenceThing, x: number, z: number) {
  let y = thing.maxY;
  if (thing.kind !== 'ledge' || thing.box.hv > 0.3) return y;
  let nearest = 0.25;
  w.city.thingsNear(x, z, nearest, t => {
    if (!fenceRib(thing.box, t)) return;
    const distance = Math.hypot(x - t.box.cx, z - t.box.cz);
    if (distance < nearest) {
      nearest = distance;
      y = t.maxY;
    }
  });
  return y;
}

function findLip(w: Ground, a: Body, r: number, vx: number, vz: number): Lip | null {
  const speed = Math.hypot(vx, vz);
  if (!speed || !w.city.thingsNear) return null;
  let best: Lip | null = null;
  const offer = (thing: FenceThing) => {
    if (
      thing.kind !== 'fence' &&
      thing.kind !== 'masonry' &&
      thing.kind !== 'ledge' &&
      thing.support?.kind !== 'slab'
    )
      return;
    const b = thing.box;
    const rise = thing.maxY - a.y;
    if (!(rise > 0.45 && rise <= LIMIT_M) || (thing.minY > a.y + 0.4 && !thing.support)) return;
    const face = (nx: number, nz: number, depth: number, width: number) => {
      const along = (b.cx - a.x) * nx + (b.cz - a.z) * nz;
      const gap = Math.abs(along) - depth;
      const off = Math.abs((b.cx - a.x) * nz - (b.cz - a.z) * nx);
      const dx = nx * Math.sign(along),
        dz = nz * Math.sign(along);
      if (
        gap < r - TOUCH_M ||
        gap > REACH_M ||
        off + r > width ||
        (best && gap >= best.gap) ||
        vx * dx + vz * dz < speed * MIN_FACE_COS
      )
        return;
      best = { thing, dx, dz, gap, inset: Math.min(depth, STAND_INSET_M) };
    };
    face(b.vx, b.vz, b.hv, b.hu);
    face(b.ux, b.uz, b.hu, b.hv);
  };
  w.city.thingsNear(a.x, a.z, REACH_M, offer);
  w.city.ledgesNear?.(a.x, a.z, REACH_M, offer);
  return best;
}

export function mantle(
  w: Ground,
  a: Body,
  scale: number,
  r: number,
  vx: number,
  vz: number,
  land: (top: WalkerHeights) => void,
): Plan | null {
  const lip = findLip(w, a, r, vx, vz);
  if (!lip) return null;
  const { thing, dx, dz, gap, inset } = lip;
  const { box } = thing;
  const { x, y, z } = a;
  const maxY = lipHeight(w, thing, x + dx * (gap + inset), z + dz * (gap + inset));
  const rise = maxY - y;
  // Centimetre-rounded map coordinates versus the rendered mesh.
  if (rise > LIMIT_M + 0.005) return null;
  const { city } = w;
  const present = () => {
    if (thing.kind === 'ledge') return true;
    let found = false;
    city.thingsNear(x + dx * gap, z + dz * gap, r, t => {
      if (t.box === box) found = true;
    });
    return found;
  };
  const top: WalkerHeights = {
    mantleBox: box,
    floorAt(px, pz, limit) {
      if (boxDistance(box, px, pz) > TOUCH_M || !present()) return null;
      const height = lipHeight(w, thing, px, pz);
      return height <= limit ? height : null;
    },
    push(px, pz, radius, feet) {
      if (
        feet < lipHeight(w, thing, px, pz) - 0.08 ||
        !city.contactClear(px, pz, radius, box) ||
        city.collideVehicles(px, feet, pz, radius).hit
      )
        return city.collideCircle(px, pz, radius);
      return { x: px, z: pz };
    },
  };
  // Reach with both hands, pull the hips up outside the wall, hook a knee,
  // then transfer weight over the edge and straighten the supporting leg.
  const duration = 0.48 + 0.59 * rise;
  const grip = Math.max(0, rise - 1.48 * scale);
  const at = (t: number) => {
    const d = (gap - r) * smooth(t, 0, 0.22) + (r + inset) * smooth(t, 0.56, 0.91);
    const lift = grip * smooth(t, 0.04, 0.25) + (rise - grip) * smooth(t, 0.25, 0.79);
    return { x: x + dx * d, z: z + dz * d, y: y + lift, forward: gap - d };
  };
  const safe = (t: number) => {
    const p = at(t);
    if (
      !city.contactClear(p.x, p.z, r, box) ||
      city.collideVehicles(p.x, p.y, p.z, r).hit ||
      w.floor(p.x, p.z) > p.y + 0.04
    )
      return false;
    let clear = true;
    city.thingsNear(p.x, p.z, r, other => {
      if (
        other.box !== box &&
        !fenceRib(box, other) &&
        other.maxY > p.y + 0.01 &&
        other.minY < p.y + PERSON_HEIGHT * scale &&
        boxDistance(other.box, p.x, p.z) < r
      )
        clear = false;
    });
    return clear;
  };
  const samples = Math.ceil((rise + gap + inset) / STEP_M);
  for (let i = 0; i <= samples; i++) if (!safe(i / samples)) return null;
  let time = 0;
  const finish = () => {
    a.mantle = null;
    return false;
  };
  return {
    kind: 'mantle',
    cancel: finish,
    step(dt) {
      const next = Math.min(1, time + dt / duration);
      if (!present() || !safe(next)) return finish();
      time = next;
      const p = at(time);
      a.x = p.x;
      a.y = p.y;
      a.z = p.z;
      a.yaw = Math.atan2(-dx, -dz);
      a.mantle = { phase: time, up: maxY - p.y, forward: p.forward };
      if (time < 1) return true;
      land(top);
      return finish();
    },
  };
}
