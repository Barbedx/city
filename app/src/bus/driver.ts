// Short-range bus driving on a scheduled route. Only the trip clock can slow down.
import { rectangleGap } from '../drive/impact-geometry';
import type { RoadBody } from '../traffic/traffic-bodies';
import { RIBBON_STEP_M } from '../traffic/traffic-ribbon';
import type { TrafficCar } from '../traffic/traffic-car';
import type { TrafficPoint } from '../traffic/traffic-roads';
import { signalColor } from '../traffic/signal-phase';
import type { PathPose } from './path';
import type { BusState, Line } from './timetable';

const REACH_M = 90;
const BRAKE_MPS2 = 2.4;
const ACCEL_MPS2 = 1.1;
const GAP_M = 1.4;
const FOLLOW_S = 0.8;
const SIDE_M = 0.08;
const MIN_STEP_M = 0.19;
const MIN_LOOK_M = 5;
const STEP_SHARE = 0.65;
const LIGHT_M = 1.7;
const AMBER_MPS2 = 3.4;

const STILL_MPS = 0.15;
const CRAWL_MPS = 0.5;
const STOPPED_GAP_M = 3.25;
const PARALLEL_COS = 0.8;
const REQUEST_COS = 0.85;
const CROSSING_COS = 0.84;
const CROSSING_M = 40;
const YIELD_S = 2;
const CAR_LOOK_M = 5;
const CAR_LOOK_S = 1.6;
const CAR_STEP = 2;
const BUS_CROSSING_M = 50;
const BUS_CROSSING_COS = 0.6;
const SAME_LOOP_M = 180;
const BUS_LOOK_M = 18;
const BUS_LOOK_S = 3;
const MAX_LOOK_M = 27;
const BUS_STEP_M = 1.5;
const QUEUE_LIMIT = 10;
const WALKER_M = 0.8;
const EXIT_LANE_M = 3;

export interface Coach extends RoadBody {
  plan: Line;
  bus: number;
  state: BusState;
  slot: number;
  behind: Coach | Car | null;
  yielding: Coach | null;
  delay: Float64Array;
  active: boolean;
  s: number;
  speed: number;
}

export type Car = Pick<
  TrafficCar,
  | 'x'
  | 'z'
  | 'yaw'
  | 'length'
  | 'width'
  | 'currentSpeed'
  | 'active'
  | 'ribbon'
  | 'travel'
  | 'blocker'
  | 'wait'
>;

/** Never materialise on top of a driver or someone waiting to cross. */
export function canStart(
  bus: Coach,
  at: PathPose,
  cars: readonly Car[],
  fleet: readonly Coach[],
  player: RoadBody | null,
  walker: TrafficPoint | null,
  others: readonly RoadBody[],
): boolean {
  const touching = (other: RoadBody) =>
    rectangleGap(other.x - at.x, other.z - at.z, at.yaw, bus, other.yaw, other) < 0;
  if (player && touching(player)) return false;
  if (walker && touching({ ...walker, yaw: at.yaw, width: WALKER_M, length: WALKER_M }))
    return false;
  return (
    !cars.some(car => car.active && touching(car)) &&
    !fleet.some(other => other !== bus && other.active && touching(other)) &&
    !others.some(touching)
  );
}

/** Upper bound on the next step from the free distance between two oriented bodies. */
function allowed(
  bus: Coach,
  other: RoadBody,
  speed: number,
  hx: number,
  hz: number,
  dt: number,
  coach = false,
): number {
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
        (keepClear
          ? crossingRoom
          : Math.cos(other.yaw - bus.yaw) > PARALLEL_COS && speed < CRAWL_MPS
            ? STOPPED_GAP_M
            : GAP_M) -
        bus.speed * FOLLOW_S;
      const safe = Math.sqrt(Math.max(0, lead * lead + 2 * BRAKE_MPS2 * room));
      return Math.min(safe, Math.max(0, gap / dt + lead));
    }
    gap += Math.max(MIN_STEP_M, (free - SIDE_M) * STEP_SHARE);
  }
  return Infinity;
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

export function advance(
  bus: Coach,
  next: BusState,
  now: number,
  dt: number,
  cars: readonly Car[],
  buses: readonly Coach[],
  player: RoadBody | null,
  walker: TrafficPoint | null,
  isClosed?: (id: string) => boolean,
  others: readonly RoadBody[] = [],
): BusState {
  const { plan, delay, s, speed, bus: i } = bus;

  let cap = Math.min(next.speed, speed + ACCEL_MPS2 * dt);
  const sign = plan.path.reversing(s) ? 1 : -1;
  const hx = sign * Math.sin(bus.yaw);
  const hz = sign * Math.cos(bus.yaw);
  for (let k = 0; k < cars.length; k++) {
    const car = cars[k]!;
    if (!car.active || Math.abs(car.x - bus.x) > REACH_M || Math.abs(car.z - bus.z) > REACH_M)
      continue;
    const available = allowed(bus, car, car.currentSpeed, hx, hz, dt);
    if (available < STILL_MPS) bus.behind = car;
    if (
      available < STILL_MPS &&
      car.currentSpeed === 0 &&
      -sign * Math.cos(car.yaw - bus.yaw) < REQUEST_COS
    )
      bus.giveWay = k;
    cap = Math.min(cap, available);
    // Look into the next lane at a crossing. A car already yielding must be
    // allowed to wait outside our path without reserving the junction forever.
    if (
      -sign * Math.cos(car.yaw - bus.yaw) > CROSSING_COS ||
      car.wait > YIELD_S ||
      Math.abs(car.x - bus.x) > CROSSING_M ||
      Math.abs(car.z - bus.z) > CROSSING_M
    )
      continue;
    const k0 = Math.ceil((car.travel + car.length / 2) / RIBBON_STEP_M);
    const k1 = Math.min(
      k0 + Math.ceil((CAR_LOOK_M + car.currentSpeed * CAR_LOOK_S) / RIBBON_STEP_M),
      car.ribbon.end,
    );
    for (let k = k0; k < k1; k += CAR_STEP) {
      const anticipated = {
        x: car.ribbon.x(k),
        z: car.ribbon.z(k),
        yaw: Math.atan2(-car.ribbon.hx(k), -car.ribbon.hz(k)),
        length: car.length,
        width: car.width,
      };
      cap = Math.min(cap, allowed(bus, anticipated, 0, hx, hz, dt));
      if (!cap) break;
    }
  }
  for (const other of buses) {
    if (other === bus || !other.active) continue;
    const dx = other.x - bus.x,
      dz = other.z - bus.z;
    if (dx * hx + dz * hz <= -bus.length / 2) continue;
    const available = allowed(bus, other, other.speed, hx, hz, dt, true);
    if (available < STILL_MPS) bus.behind = other;
    cap = Math.min(cap, available);
    if (
      dx * hx + dz * hz <= 0 ||
      dx * dx + dz * dz > BUS_CROSSING_M ** 2 ||
      Math.cos(bus.yaw - other.yaw) > BUS_CROSSING_COS
    )
      continue;
    const distance = other.s - bus.s;
    if (other.plan === bus.plan && Math.abs(distance) < SAME_LOOP_M && distance < 0) continue;
    if (obstructs(bus, other, cars)) continue;
    // Claim a turn when braking starts. Otherwise both drivers creep into
    // the same junction before either one has fully stopped.
    const ahead = Math.min(MAX_LOOK_M, other.speed * BUS_LOOK_S + BUS_LOOK_M);
    for (let d = BUS_STEP_M; d <= ahead; d += BUS_STEP_M) {
      const p = other.plan.path.pose(other.s + d);
      const room = allowed(bus, { ...p, width: other.width, length: other.length }, 0, hx, hz, dt);
      if (room < next.speed) bus.yielding = other;
      cap = Math.min(cap, room);
      if (!cap) break;
    }
  }
  for (const other of others) cap = Math.min(cap, allowed(bus, other, 0, hx, hz, dt));
  if (player) {
    const signed =
      -(player.vx ?? 0) * Math.sin(player.yaw) - (player.vz ?? 0) * Math.cos(player.yaw);
    cap = Math.min(cap, allowed(bus, player, signed, hx, hz, dt));
  }
  if (walker)
    cap = Math.min(
      cap,
      allowed(bus, { ...walker, yaw: bus.yaw, width: WALKER_M, length: WALKER_M }, 0, hx, hz, dt),
    );
  if (isClosed && plan.route.rail)
    for (const crossing of plan.route.rail) {
      const ahead = crossing.s - s;
      // Once the nose is past the barrier, finish clearing the deck.
      if (ahead <= 0 || ahead > REACH_M || !isClosed(crossing.id)) continue;
      const room = Math.max(0, ahead - LIGHT_M);
      cap = Math.min(cap, Math.sqrt(2 * BRAKE_MPS2 * room), room / dt);
    }
  // A delay can put this trip on a different phase from the one in its original plan.
  if (delay[i]! > 0)
    for (const signal of plan.route.signals) {
      const ahead = signal.s - s;
      if (ahead <= 0 || ahead > REACH_M) continue;
      const colour = signalColor(now, signal.offsetS, signal.axis);
      if (colour === 'green' || (colour === 'amber' && ahead < (speed * speed) / (2 * AMBER_MPS2)))
        continue;
      const room = Math.max(0, ahead - LIGHT_M);
      cap = Math.min(cap, Math.sqrt(2 * BRAKE_MPS2 * room), room / dt);
    }
  if (next.speed <= cap) return next;
  delay[i]! += dt * (1 - cap / next.speed);
  const held = plan.state(i, now - delay[i]!);
  held.speed = Math.min(held.speed, cap);
  return held;
}
