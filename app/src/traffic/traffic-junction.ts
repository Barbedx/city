// Only conflicting paths compete for priority. On equal streets give way to the right,
// then to oncoming traffic when turning left. The driver resolves circular waits.
import type { BodyTable } from './traffic-bodies';
import { NO_BLOCKER, SIGNAL_BLOCKER, STANDING_MPS, type TrafficCar } from './traffic-car';
import { RIBBON_STEP_M } from './traffic-ribbon';
import { junctionAt, type JunctionAhead } from './traffic-route';

/** A driver starts to look at a junction this far before it, m. */
const APPROACH_M = 34;
/** The nose stops this far before the turning curve, m. */
const STOP_GAP_M = 0.4;
/** Two ways closer than this cannot be driven at once, m. */
const WAY_CLEARANCE_M = 2.6;
/** Braking a driver plans with, and the hardest one before "too late to stop", m/s². */
const PLAN_BRAKE_MPS2 = 3;
const HARD_BRAKE_MPS2 = 5.5;
/** Slowest speed used to estimate arrival times, m/s. */
const ESTIMATE_SPEED_MPS = 4;
/** Time left between two cars that cross, s. */
const GAP_S = 1.2;
/** After this long at the line the driver goes before peers who have not entered, s. */
const PATIENCE_S = 7;
/** Length assumed for a junction the ribbon has not crossed yet, m. */
const UNKNOWN_LENGTH_M = 20;
/** Free road wanted behind the junction before entering it, m. */
const EXIT_ROOM_M = 2;

const exitOf = (junction: JunctionAhead): number =>
  Number.isFinite(junction.exit) ? junction.exit : junction.enter + UNKNOWN_LENGTH_M;

/** True when `a` goes before `b`. */
function goesFirst(
  a: TrafficCar,
  aWay: JunctionAhead,
  b: TrafficCar,
  bWay: JunctionAhead,
  aFirstByIndex: boolean,
): boolean {
  if (aWay.rank !== bWay.rank) return aWay.rank > bWay.rank;
  const aPatient = a.wait < PATIENCE_S;
  if (aPatient !== b.wait < PATIENCE_S) return !aPatient;
  // Sample before the curve. Nearly parallel or opposing approaches use the turn rule.
  const ai = Math.max(a.ribbon.first, Math.floor(aWay.enter / RIBBON_STEP_M));
  const bi = Math.max(b.ribbon.first, Math.floor(bWay.enter / RIBBON_STEP_M));
  const cross = a.ribbon.hx(ai) * b.ribbon.hz(bi) - a.ribbon.hz(ai) * b.ribbon.hx(bi);
  if (Math.abs(cross) > 0.5) return cross > 0;
  const aLeft = aWay.signal < 0;
  if (aLeft !== bWay.signal < 0) return !aLeft;
  if (a.arrival !== b.arrival) return a.arrival < b.arrival;
  return aFirstByIndex;
}

/** Width to the outer corner on a bend. On a circular arc the chord
 * divided by the change in unit heading is the turn radius, m. */
function sweptHalfWidth(car: TrafficCar, start: number, end: number): number {
  const { ribbon, length, width } = car;
  if (end <= start) return width / 2;
  const hx = ribbon.hx(end) - ribbon.hx(start);
  const hz = ribbon.hz(end) - ribbon.hz(start);
  const turn2 = hx * hx + hz * hz;
  if (turn2 === 0) return width / 2;
  const dx = ribbon.x(end) - ribbon.x(start);
  const dz = ribbon.z(end) - ribbon.z(start);
  const radius = Math.sqrt((dx * dx + dz * dz) / turn2);
  const side = radius + width / 2;
  return Math.sqrt(side * side + (length * length) / 4) - radius;
}

/** Whether two ways over one junction come too close; `behind` cuts what `b` has already driven. */
function waysCross(
  a: TrafficCar,
  aWay: JunctionAhead,
  b: TrafficCar,
  bWay: JunctionAhead,
  behind: number,
): boolean {
  const aEnd = Math.min(Math.ceil(exitOf(aWay) / RIBBON_STEP_M), a.ribbon.end - 1);
  const bEnd = Math.min(Math.ceil(exitOf(bWay) / RIBBON_STEP_M), b.ribbon.end - 1);
  const bStart = Math.max(Math.floor(behind / RIBBON_STEP_M), b.ribbon.first);
  const aStart = Math.max(Math.floor(aWay.enter / RIBBON_STEP_M), a.ribbon.first);
  const width = sweptHalfWidth(a, aStart, aEnd) + sweptHalfWidth(b, bStart, bEnd);
  // Parallel tangents at closest approach can be out of phase by half a
  // ribbon step. Include that distance along the road in the squared test.
  const clearance2 = Math.max(WAY_CLEARANCE_M ** 2, width * width + (RIBBON_STEP_M / 2) ** 2);
  for (let i = aStart; i <= aEnd; i++) {
    const x = a.ribbon.x(i);
    const z = a.ribbon.z(i);
    for (let k = bStart; k <= bEnd; k++) {
      const dx = b.ribbon.x(k) - x;
      const dz = b.ribbon.z(k) - z;
      if (dx * dx + dz * dz < clearance2) return true;
    }
  }
  return false;
}

/** Must `car` let `other` pass at the junction it stands before? */
function mustYield(
  car: TrafficCar,
  index: number,
  way: JunctionAhead,
  clearTime: number,
  other: TrafficCar,
  otherIndex: number,
  breakTie: boolean,
): boolean {
  if (other.blocker === SIGNAL_BLOCKER) return false;
  const { route } = other;
  for (let k = route.junctionFirst; k < route.junctionEnd; k++) {
    const theirs = junctionAt(route, k);
    if (theirs.zone !== way.zone) continue;
    // Cars of one lane just follow each other.
    if (theirs.edge === way.edge) return false;
    const tail = other.travel - other.length / 2;
    if (tail > exitOf(theirs)) continue;
    if (k >= other.promised) {
      const distance = theirs.enter - (other.travel + other.length / 2);
      const v = other.currentSpeed;
      // Break a circle only among waiting drivers. Still check cars already
      // crossing, approaching at speed and blocking the exit.
      if (breakTie && v < STANDING_MPS) return false;
      // A fast car that would have to brake hard is let past, whoever has the right of way.
      const canStop = distance > (v * v) / (2 * PLAN_BRAKE_MPS2);
      if (canStop && !goesFirst(other, theirs, car, way, otherIndex < index)) return false;
      // Standing for another reason, in a queue for example, gives the turn away.
      if (v < STANDING_MPS && !other.yielding && other.blocker !== NO_BLOCKER) return false;
      if (distance > APPROACH_M) return false;
      if (distance / Math.max(v, ESTIMATE_SPEED_MPS) > clearTime) return false;
    }
    return waysCross(car, way, other, theirs, Math.max(theirs.enter, tail));
  }
  return false;
}

const OPPOSING_COS = -0.65;
const CREEP_MPS = 2.8;
const FRONT_GAP_M = 2;
/** Scheduled buses do not have a traffic ribbon. Before a left turn, test
 * the crossing of the oncoming lane against their current approach. */
function oncomingBus(
  car: TrafficCar,
  way: JunctionAhead,
  clearTime: number,
  bodies: BodyTable,
  first: number,
) {
  const r = car.ribbon;
  const start = Math.max(r.first, Math.floor(way.enter / RIBBON_STEP_M));
  const stop = Math.min(r.end - 1, Math.ceil(exitOf(way) / RIBBON_STEP_M));
  for (let i = first; i < bodies.count; i++) {
    const bus = bodies.scheduled[i];
    if (!bus || bus.reservedBy) continue;
    const hx = bodies.hx[i]!,
      hz = bodies.hz[i]!;
    if (hx * r.hx(start) + hz * r.hz(start) > OPPOSING_COS) continue;
    const speed = hx * bodies.vx[i]! + hz * bodies.vz[i]!;
    if (speed < STANDING_MPS && car.wait > PATIENCE_S) continue;
    const range = Math.max(speed, CREEP_MPS) * clearTime + FRONT_GAP_M;
    for (let k = start; k <= stop; k++) {
      const x = r.x(k) - bus.x,
        z = r.z(k) - bus.z;
      const along = x * hx + z * hz - bus.length / 2;
      if (
        along >= -bus.length &&
        along < range &&
        Math.abs(x * hz - z * hx) < (car.width + bus.width) / 2
      )
        return i;
    }
  }
  return NO_BLOCKER;
}

/** Why a car waits at a junction. */
export interface JunctionWait {
  /** Metres it may still drive before the stop line (Infinity: go on). */
  room: number;
  /** Body slot it lets past, or NO_BLOCKER. */
  yieldTo: number;
}

/**
 * Finds out whether the car has to wait at its next junction. `standing` is the body slot of the
 * nearest standing car on its way (or NO_BLOCKER), `standingAt` where along the ribbon it begins.
 */
export function readJunction(
  cars: readonly TrafficCar[],
  index: number,
  now: number,
  standing: number,
  standingAt: number,
  out: JunctionWait,
  breakTie = false,
  bodies?: BodyTable,
): void {
  out.room = Number.POSITIVE_INFINITY;
  out.yieldTo = NO_BLOCKER;
  const car = cars[index]!;
  const { route } = car;
  const half = car.length / 2;
  while (
    route.junctionFirst < route.junctionEnd &&
    car.travel - half > junctionAt(route, route.junctionFirst).exit
  )
    route.junctionFirst++;
  // A red light lets the other phase enter even if this turn began just
  // before the signal. On restarting, check who is still clearing it.
  if (car.blocker === SIGNAL_BLOCKER && car.currentSpeed < STANDING_MPS)
    car.promised = route.junctionFirst;
  else car.promised = Math.max(car.promised, route.junctionFirst);
  if (car.promised >= route.junctionEnd) return;
  const way = junctionAt(route, car.promised);
  const toJunction = way.enter - (car.travel + half);
  const room = toJunction - STOP_GAP_M;
  if (room > APPROACH_M) {
    car.arrival = now;
    return;
  }
  const v = car.currentSpeed;
  if (toJunction < (v * v) / (2 * HARD_BRAKE_MPS2) && v > 1) {
    // Use the entry itself. A driver already braking can spend the
    // clearance before it on a long frame without claiming priority.
    car.promised++;
    return;
  }
  const exit = exitOf(way);
  // Nobody waits in the middle of a junction for a queue behind it.
  if (
    standing !== NO_BLOCKER &&
    standingAt > way.enter &&
    standingAt < exit + car.length + EXIT_ROOM_M
  )
    out.yieldTo = standing;
  const clearTime =
    (Math.max(room, 0) + exit - way.enter + car.length) / Math.max(v, ESTIMATE_SPEED_MPS) + GAP_S;
  if (way.signal < 0 && bodies && out.yieldTo === NO_BLOCKER)
    out.yieldTo = oncomingBus(car, way, clearTime, bodies, cars.length);
  for (let i = 0; i < cars.length && out.yieldTo === NO_BLOCKER; i++) {
    const other = cars[i]!;
    if (i === index || !other.active || other.wrecked) continue;
    if (mustYield(car, index, way, clearTime, other, i, breakTie)) out.yieldTo = i;
  }
  if (out.yieldTo !== NO_BLOCKER) out.room = Math.max(room, 0);
  // The promise is given only when braking would have to begin.
  else if (room < (v * v) / (2 * PLAN_BRAKE_MPS2) + 1) car.promised++;
}
