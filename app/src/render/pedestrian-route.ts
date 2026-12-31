// Local route decisions. Only join touching pavement ends; crossing a road belongs to a zebra.
import type { CityCollision } from '../drive/city-collision';
import { samplePath, type SidewalkPath } from './pedestrian-network';
import type { SimPed } from './pedestrian-sim';
import { advanceErrand } from './pedestrian-errand';

const JOIN_M = 0.25;
const LOOK_M = 9;
const SIGHT_M = 160;
const PROBE_M = 4;
// A road junction is the address; walkers stop at the nearest kerb, not in traffic.
const ARRIVAL_M = 11;
const SEARCH_STEP_M = 6;
const SEARCHES_PER_STEP = 2;
const STOP_MARGIN_M = 0.3;
type End = { path: SidewalkPath; dir: 1 | -1 };
type Target = End & { s: number; x: number; z: number };

/** Index ends once, not a search through the city on each turn. */
export function pavementLinks(paths: SidewalkPath[]) {
  const ends = new Map<number, End[]>();
  const cell = (x: number, z: number) => Math.floor(x) * 1048576 + Math.floor(z);
  for (const path of paths) {
    for (const dir of [1, -1] as const) {
      const i = dir === 1 ? 0 : path.xs.length - 1;
      const key = cell(path.xs[i]!, path.zs[i]!);
      let list = ends.get(key);
      if (!list) ends.set(key, (list = []));
      list.push({ path, dir });
    }
  }
  return (ped: SimPed, clear: (x: number, z: number) => boolean) => {
    const [x, z, tx, tz] = samplePath(ped.path, ped.dir > 0 ? ped.path.total : 0);
    const destination = ped.mood.plan?.destination;
    let best = -Infinity;
    let next: End | undefined;
    for (let i = Math.floor(x - JOIN_M); i <= x + JOIN_M; i++) {
      for (let j = Math.floor(z - JOIN_M); j <= z + JOIN_M; j++) {
        const list = ends.get(cell(i, j));
        if (!list) continue;
        for (const end of list) {
          if (end.path === ped.path) continue;
          const [a, b, u, v] = samplePath(end.path, end.dir > 0 ? 0 : end.path.total);
          let score = (tx * u + tz * v) * ped.dir * end.dir;
          if ((!destination && score <= -0.5) || Math.hypot(a - x, b - z) > JOIN_M) continue;
          const [aheadX, aheadZ] = samplePath(end.path, end.dir > 0 ? 0.5 : end.path.total - 0.5);
          if (!clear(x, z) || !clear(a, b) || !clear(aheadX, aheadZ)) continue;
          const reach = Math.min(SIGHT_M, end.path.total);
          let open = true;
          let closest = Infinity;
          for (let d = Math.min(PROBE_M, reach); ; d = Math.min(d + PROBE_M, reach)) {
            const [px, pz] = samplePath(end.path, end.dir > 0 ? d : end.path.total - d);
            if (Math.hypot(px - x, pz - z) > SIGHT_M) break;
            if (!clear(px, pz)) {
              open = false;
              break;
            }
            if (destination) {
              closest = Math.min(closest, Math.hypot(px - destination.x, pz - destination.z));
              if (closest <= ARRIVAL_M) break;
            }
            if (d >= reach) break;
          }
          if (!open) continue;
          if (destination) score -= closest;
          if (score <= best) continue;
          best = score;
          next = end;
        }
      }
    }
    return next;
  };
}

/** Project nearby real objects onto the current walk. An obstacle is never an arrival. */
export function streetDestinations(city: CityCollision) {
  const targets = new WeakMap<SimPed, Target>();
  const searched = new WeakMap<SimPed, End & { s: number }>();
  let searches = 0;
  return {
    begin() {
      searches = 0;
    },
    distance(p: SimPed): number {
      const plan = p.mood.plan;
      if (plan?.destination && !p.hurryS && !p.offX && !p.offZ) {
        const goal = plan.destination;
        plan.remaining = Math.hypot(goal.x - p.x, goal.z - p.z);
        if (plan.remaining > ARRIVAL_M) return Infinity;
        p.mood.faceYaw = Math.atan2(p.x - goal.x, p.z - goal.z);
        delete plan.destination;
        p.mood.waitS = advanceErrand(plan, plan.remaining);
        return 0;
      }
      if (
        !plan ||
        p.running ||
        p.hurryS ||
        p.guest ||
        p.officer ||
        plan.returning ||
        !city.thingsNear
      )
        return Infinity;
      let target = targets.get(p);
      if (
        target &&
        (target.path !== p.path || target.dir !== p.dir || (target.s - p.s) * p.dir < -0.2)
      ) {
        targets.delete(p);
        target = undefined;
      }
      if (!target) {
        const last = searched.get(p);
        if (
          searches >= SEARCHES_PER_STEP ||
          (last &&
            last.path === p.path &&
            last.dir === p.dir &&
            Math.abs(p.s - last.s) < SEARCH_STEP_M)
        )
          return Infinity;
        searches++;
        const { path, dir, s } = p;
        searched.set(p, { path, dir, s });
        const [x, z, tx, tz] = samplePath(path, s);
        const ahead = Math.min(LOOK_M, dir > 0 ? path.total - s : s);
        city.thingsNear(x + (tx * dir * ahead) / 2, z + (tz * dir * ahead) / 2, 7, thing => {
          if (
            plan.goal === 'shopping'
              ? thing.kind !== 'kiosk'
              : plan.goal === 'meeting'
                ? thing.kind !== 'shelter' && !thing.parkBench
                : !thing.parkBench
          )
            return;
          const { cx, cz } = thing.box;
          const along = ((cx - x) * tx + (cz - z) * tz) * dir;
          if (along < 1 || along > ahead) return;
          const at = s + dir * along;
          if (at < STOP_MARGIN_M || at > path.total - STOP_MARGIN_M) return;
          const [px, pz] = samplePath(path, at);
          if (Math.hypot(cx - px, cz - pz) > 3.5 || !city.isClear(px, pz, 0.35)) return;
          if (!target || (target.s - at) * dir > 0) target = { path, dir, s: at, x: cx, z: cz };
        });
        if (!target) return Infinity;
        targets.set(p, target);
      }
      const remaining = (target.s - p.s) * p.dir;
      if (remaining > 0.08) return remaining;
      targets.delete(p);
      p.mood.faceYaw = Math.atan2(p.x - target.x, p.z - target.z);
      p.mood.waitS = advanceErrand(plan, plan.remaining);
      return 0;
    },
  };
}
