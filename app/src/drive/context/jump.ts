// A short committed leap. Both the preview and each live sweep use the same capsule samples.
import { boxDistance } from '../city-collision';
import { PERSON_HEIGHT } from '../impact-geometry';
import type { FenceThing } from '../fences';
import type { Ground } from './seats';
import type { Body, Plan } from './sit';

// The highest post on a sloping section can stand above the local handrail.
const RAIL_LIMIT_M = 1.35;
const RAIL_RISE_M = 0.3;
const MAX_RAIL_STEP_M = 0.6;
const MIN_APPROACH_COS = 0.4;
// Contact at take-off is expected, including a centimetre-rounded joint.
const JOINT_M = 0.035;
// Road decks include an extra shoulder and a driving margin beyond the visible rail.
const DECK_SEARCH_M = 2.6;
const DECK_STEP_M = 0.25;
const LIMIT_M = 1,
  MAX_THICK_M = 0.42,
  RUN_UP_M = 2.25,
  SWEEP_M = 0.105;
const LAND_MARGIN_M = 0.32,
  CLEARANCE_M = 0.07,
  MAX_DROP_M = 0.32,
  MIN_SPEED_MPS = 0.8;
interface Barrier {
  panel: FenceThing;
  enter: number;
  exit: number;
  height: number;
}

export function jump(
  w: Ground,
  a: Body,
  scale: number,
  r: number,
  vx: number,
  vz: number,
): Plan | null {
  const speed = Math.hypot(vx, vz);
  if (w.roof || speed < MIN_SPEED_MPS || !w.city.thingsNear) return null;
  const direct = arc(w, a, scale, r, vx / speed, vz / speed, speed);
  if (direct || !w.allowDrop) return direct;
  // Approach a bend square to its nearest span. A tiny connector between
  // two spans can point back along the bridge and is not a steering guide.
  let nx = 0,
    nz = 0,
    nearest = Infinity;
  w.city.thingsNear(a.x, a.z, RUN_UP_M + r, t => {
    if (t.kind !== 'rail') return;
    const b = t.box,
      d = boxDistance(b, a.x, a.z),
      dot = (b.vx * vx + b.vz * vz) / speed;
    if (
      b.hu < r ||
      d >= nearest ||
      Math.abs(dot) < MIN_APPROACH_COS ||
      ((b.cx - a.x) * b.vx + (b.cz - a.z) * b.vz) * dot <= 0
    )
      return;
    nearest = d;
    nx = b.vx * Math.sign(dot);
    nz = b.vz * Math.sign(dot);
  });
  return nearest === Infinity ? null : arc(w, a, scale, r, nx, nz, speed);
}

function arc(
  w: Ground,
  a: Body,
  scale: number,
  r: number,
  dx: number,
  dz: number,
  speed: number,
): Plan | null {
  const { x, y, z } = a;
  const railLimit = Math.min(RAIL_LIMIT_M, scale * 1.4) + (w.allowDrop ? RAIL_RISE_M : 0);
  const reach = Math.min(RUN_UP_M, 0.65 + speed * 0.32);
  const first = (): Barrier | null => {
    let found: Barrier | null = null;
    w.city.thingsNear!(x, z, reach + r, t => {
      const rail = t.kind === 'rail';
      if (!rail && t.kind !== 'fence' && t.kind !== 'masonry') return;
      const b = t.box,
        across = dx * b.vx + dz * b.vz;
      if (Math.abs(across) < 0.55 || b.hv * 2 > MAX_THICK_M) return;
      const centre = ((b.cx - x) * b.vx + (b.cz - z) * b.vz) / across;
      const half = (b.hv + r + (rail ? JOINT_M : 0)) / Math.abs(across);
      const u = (x + dx * centre - b.cx) * b.ux + (z + dz * centre - b.cz) * b.uz;
      if (
        centre <= 0 ||
        centre > reach ||
        centre < half - ((rail ? 2 : 1) * JOINT_M) / Math.abs(across) ||
        Math.abs(u) + (rail ? -JOINT_M : r) > b.hu ||
        (found && found.enter <= centre - half)
      )
        return;
      // No boosted reverse leap from the bed onto the deck.
      if (rail && y < t.minY - MAX_RAIL_STEP_M) return;
      const base = rail ? y : Math.min(y, Math.max(t.minY, w.city.walkHeight(x, z)));
      const height = t.maxY - base;
      if (
        !Number.isFinite(height) ||
        height <= 0 ||
        height > (rail ? railLimit : Math.min(LIMIT_M, scale * 1.15)) + 1e-5
      )
        return;
      found = { panel: t, enter: Math.max(0, centre - half), exit: centre + half, height };
    });
    return found;
  };
  const obstacle = first();
  if (!obstacle) return null;
  const { panel, enter, exit } = obstacle;
  let height = obstacle.height;
  // At an uphill joint the capsule crosses both panels. Clear the higher post,
  // including when the jump is triggered while already leaning on the lower one.
  if (panel.kind === 'rail') {
    const middle = (enter + exit) / 2;
    const cx = x + dx * middle,
      cz = z + dz * middle;
    w.city.thingsNear!(cx, cz, r + JOINT_M, t => {
      if (t.kind === 'rail' && boxDistance(t.box, cx, cz) <= r + JOINT_M)
        height = Math.max(height, t.maxY - y);
    });
    if (height > railLimit) return null;
  }
  const bounds = w.city.bounds();
  const normalRange = (speed * 17) / 30;
  const bow = (t: number) => 4 * t * (1 - t);
  const normal =
    normalRange >= exit + LAND_MARGIN_M &&
    0.507 * Math.min(bow(enter / normalRange), bow(exit / normalRange)) >= height + CLEARANCE_M;
  let length = normal ? normalRange : exit + LAND_MARGIN_M + Math.min(0.45, speed * 0.075);
  const footprint = [
    [r, 0],
    [-r, 0],
    [0, r],
    [0, -r],
  ] as const;
  // Cross the driving margin at a bridge edge. A mixed shore or a sheer drop
  // is a valid destination: the player's fall, not the planner, handles impact.
  if (panel.kind === 'rail' && w.allowDrop && w.city.deckAt(x, z) !== null) {
    const limit = length + DECK_SEARCH_M;
    while (length + DECK_STEP_M <= limit) {
      const lx = x + dx * length,
        lz = z + dz * length;
      if (
        w.city.deckAt(lx, lz) === null &&
        footprint.every(([px, pz]) => w.city.deckAt(lx + px, lz + pz) === null)
      )
        break;
      length += DECK_STEP_M;
    }
  }
  const landX = x + length * dx,
    landZ = z + length * dz;
  const floor = w.floor(landX, landZ);
  const endY = w.allowDrop ? Math.max(y, floor) : floor;
  if (
    Math.abs(endY - y) > MAX_DROP_M ||
    landX < bounds.minX + 1 ||
    landZ < bounds.minZ + 1 ||
    landX > bounds.maxX - 1 ||
    landZ > bounds.maxZ - 1
  )
    return null;
  for (const [px, pz] of footprint) {
    const lx = landX + px,
      lz = landZ + pz;
    const rise = w.floor(lx, lz) - endY;
    if (rise > 0.15 || (!w.allowDrop && (rise < -0.15 || w.wet(lx, lz)))) return null;
  }
  // A late press against a panel starts vertically. Cross only during the high part of the arc.
  const peak = normal
    ? 0.507
    : Math.max(0.55, (height + CLEARANCE_M + Math.max(0, y - endY)) / 0.82);
  const duration = normal
    ? 17 / 30
    : Math.max(Math.sqrt((8 * peak) / 14), length / Math.max(speed, 3.8));
  const start = normal ? 0 : 0.3,
    stop = 1 - start;
  const along = (t: number) =>
    normal
      ? t * length
      : t < start
        ? (enter * t) / start
        : t < stop
          ? enter + ((exit - enter) * (t - start)) / (stop - start)
          : exit + ((length - exit) * (t - stop)) / start;
  const at = (t: number) => {
    const d = along(t);
    return { x: x + dx * d, z: z + dz * d, y: y + (endY - y) * t + peak * bow(t) };
  };
  // Props such as low beams and benches aren't street walls. Check the moving body's
  // vertical interval as well as the flat blockers; do not turn these into world colliders.
  const bodyHeight = PERSON_HEIGHT * scale;
  const rail = panel.kind === 'rail';
  const safe = (t: number) => {
    const p = at(t);
    const radius = rail && t <= start ? r - JOINT_M : r;
    const crossing = boxDistance(panel.box, p.x, p.z) < radius - 1e-6;
    if (crossing && p.y < panel.maxY + 0.01) return false;
    if (w.city.collideVehicles(p.x, p.y, p.z, r).hit) return false;
    if (!w.city.contactClear(p.x, p.z, radius, panel.box, rail ? p.y : undefined)) return false;
    let blocked = false;
    w.city.thingsNear!(p.x, p.z, r, other => {
      if (other.box === panel.box || other.maxY <= p.y + 0.01 || other.minY >= p.y + bodyHeight)
        return;
      if (boxDistance(other.box, p.x, p.z) < (other.kind === 'rail' ? radius : r)) blocked = true;
    });
    if (blocked) return false;
    const ground = w.floor(p.x, p.z);
    if (ground > p.y + 0.03) return false;
    if (w.allowDrop) return true;
    return Math.abs(ground - y) <= MAX_DROP_M && !w.wet(p.x, p.z);
  };
  const samples = Math.ceil(length / SWEEP_M);
  for (let i = 0; i <= samples; i++) if (!safe(i / samples)) return null;
  let time = 0,
    done = false;
  const finish = () => {
    done = true;
    a.tuck = 0;
    return false;
  };
  return {
    kind: 'jump',
    cancel: finish,
    step(dt) {
      if (done) return false;
      const to = Math.min(1, time + dt / duration);
      const n = Math.max(1, Math.ceil((along(to) - along(time)) / SWEEP_M));
      for (let i = 1; i <= n; i++) if (!safe(time + ((to - time) * i) / n)) return finish();
      time = to;
      Object.assign(a, at(time));
      a.tuck = (normal ? 0.35 : 0.95) * bow(time);
      return time < 1 || finish();
    },
  };
}
