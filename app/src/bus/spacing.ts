// Spacing on a shared lane and priority where branches meet.
import { rectangleGap } from '../drive/impact-geometry';
import type { RoadBody } from '../traffic/traffic-bodies';
import type { Coach, Car } from './driver';
import type { BusState } from './timetable';

export const BRAKE_MPS2 = 2.4;
export const STILL_MPS = 0.15;
const GAP_M = 1.4;
const FOLLOW_S = 0.8;
const SIDE_M = 0.08;
const MIN_STEP_M = 0.19;
const MIN_LOOK_M = 5;
const STEP_SHARE = 0.65;
const CRAWL_MPS = 0.5;
const STOPPED_GAP_M = 3.25;
// The station has a row of 13 m bays for coaches up to 11.2 m long.
const BERTH_GAP_M = 1.15;
const PARALLEL_COS = 0.8;
const BUS_CROSSING_M = 50;
const BUS_CROSSING_COS = 0.6;
const SAME_LOOP_M = 180;
const BUS_LOOK_M = 18;
const BUS_LOOK_S = 3;
const MAX_LOOK_M = 27;
const BUS_STEP_M = 1;
const MERGE_SIDE_M = 0.6;
const RESERVE_M = 1.7;
const QUEUE_LIMIT = 10;
const EXIT_LANE_M = 3;

/** Upper bound on the next step from the free distance between two oriented bodies. */
export function allowed(
  bus: Coach,
  other: RoadBody,
  speed: number,
  hx: number,
  hz: number,
  dt: number,
  obstacle: 'ordinary' | 'coach' | 'berth' | 'forecast' = 'ordinary',
): number {
  const coach = obstacle === 'coach' || obstacle === 'berth';
  const reserve = obstacle === 'forecast' ? RESERVE_M : 0;
  const queueGap = obstacle === 'berth' ? BERTH_GAP_M : STOPPED_GAP_M;
  const x = other.x - bus.x;
  const z = other.z - bus.z;
  const along = x * hx + z * hz;
  const exit = coach && speed < CRAWL_MPS && Math.cos(bus.yaw - other.yaw) < PARALLEL_COS;
  const crossingRoom = bus.length + bus.width * 2 + GAP_M;
  const reach =
    (exit ? crossingRoom : 0) +
    MIN_LOOK_M +
    bus.speed * FOLLOW_S +
    bus.speed ** 2 / (2 * BRAKE_MPS2);
  if (along < -(bus.length + other.length) / 2 || along > reach + (bus.length + other.length) / 2)
    return Infinity;
  const start = rectangleGap(x, z, bus.yaw, bus, other.yaw, other);
  // A turn swings the nose round. Follow the actual route until there is room to
  // stop, advancing farther when the separating axes show more empty road.
  let gap = Math.max(0, (start - SIDE_M) * STEP_SHARE);
  while (gap <= reach) {
    const p = bus.plan.path.pose(bus.s + gap);
    const free = rectangleGap(other.x - p.x, other.z - p.z, p.yaw, bus, other.yaw, other);
    if (free <= SIDE_M) {
      const lead = Math.max(
        0,
        speed * Math.cos(other.yaw - p.yaw) * (bus.plan.path.reversing(bus.s) ? -1 : 1),
      );
      // A queuing coach beyond a turn leaves no safe space for our rear.
      // Keep the crossing free until the exit can take the whole vehicle.
      const join = exit ? bus.plan.path.pose(bus.s + gap + (bus.length + other.length) / 2) : null;
      const keepClear =
        join &&
        Math.cos(other.yaw - join.yaw) > BUS_CROSSING_COS &&
        Math.hypot(other.x - join.x, other.z - join.z) < EXIT_LANE_M;
      const room =
        gap -
        reserve -
        (keepClear
          ? crossingRoom
          : Math.cos(other.yaw - bus.yaw) > PARALLEL_COS && speed < CRAWL_MPS
            ? queueGap
            : GAP_M) -
        bus.speed * FOLLOW_S;
      const safe = Math.sqrt(Math.max(0, lead * lead + 2 * BRAKE_MPS2 * room));
      return Math.min(safe, Math.max(0, gap / dt + lead));
    }
    gap += Math.max(MIN_STEP_M, (free - SIDE_M) * STEP_SHARE);
  }
  return Infinity;
}

const CLAIM_M = 0.6;
const CLAIM_STEP_M = 0.66;
function committed(self: Coach, other: Coach, distance: number) {
  // If our hull is already inside their swept path, we must clear the
  // junction. Stopping here would make it impossible for them to pass.
  const extent = (self.length + other.length) / 2 + self.width;
  const end = distance + extent;
  for (let d = Math.max(0, distance - extent); d < end;) {
    const p = other.plan.path.pose(other.s + d);
    const gap = rectangleGap(self.x - p.x, self.z - p.z, p.yaw, other, self.yaw, self);
    if (gap < CLAIM_M) return true;
    d += Math.max(CLAIM_STEP_M, (gap - CLAIM_M) * STEP_SHARE);
  }
  return false;
}

// A forecast must never hold a bus that is already blocking the way out.
function obstructs(self: Coach, other: Coach, cars: readonly Car[]) {
  let at: Coach | Car | null = other;
  for (let hop = 0; hop < QUEUE_LIMIT && at; hop++) {
    if ('plan' in at) {
      if (at.behind === self) return true;
      if (at.yielding === self) return true;
      at = at.behind ?? at.yielding;
    } else {
      if (at.blocker === self.slot) return true;
      at = cars[at.blocker] ?? null;
    }
  }
  return false;
}

export function coachLimit(
  bus: Coach,
  next: BusState,
  cars: readonly Car[],
  buses: readonly Coach[],
  hx: number,
  hz: number,
  dt: number,
  cap: number,
) {
  const { plan } = bus;
  for (const other of buses) {
    if (other === bus || !other.active) continue;
    const dx = other.x - bus.x,
      dz = other.z - bus.z;
    const aheadOf = dx * hx + dz * hz;
    if (aheadOf <= -bus.length / 2) continue;
    const alongside =
      other.state.stop !== null &&
      other.plan.route.stops[other.state.stop]!.stop === plan.route.stops[next.next]!.stop;
    const available = allowed(bus, other, other.speed, hx, hz, dt, alongside ? 'berth' : 'coach');
    if (available < STILL_MPS) bus.behind = other;
    cap = Math.min(cap, available);
    if (aheadOf <= 0 || dx * dx + dz * dz > BUS_CROSSING_M ** 2) continue;
    const parallel = Math.cos(bus.yaw - other.yaw) > BUS_CROSSING_COS;
    const distance = other.s - bus.s;
    if (other.plan === bus.plan && Math.abs(distance) < SAME_LOOP_M && (parallel || distance < 0))
      continue;
    // Two branches of a route can join at a shallow angle. The bus already
    // entering the lane sweeps its rear across the second driver's path.
    if (parallel && Math.abs(dx * hz - dz * hx) < MERGE_SIDE_M) continue;
    if (obstructs(bus, other, cars) || committed(bus, other, Math.hypot(dx, dz))) continue;
    // Claim a turn when braking starts. Otherwise both drivers creep into
    // the same junction before either one has fully stopped.
    const ahead = Math.min(MAX_LOOK_M, other.speed * BUS_LOOK_S + BUS_LOOK_M);
    for (let d = BUS_STEP_M; d <= ahead; d += BUS_STEP_M) {
      const p = other.plan.path.pose(other.s + d);
      const room = allowed(
        bus,
        { ...p, width: other.width, length: other.length },
        0,
        hx,
        hz,
        dt,
        'forecast',
      );
      if (room < next.speed) bus.yielding = other;
      cap = Math.min(cap, room);
      if (!cap) break;
    }
  }
  return cap;
}
