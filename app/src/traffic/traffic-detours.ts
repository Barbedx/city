import { FENCE_BLOCKER, PERSON_BLOCKER, type TrafficCar } from './traffic-car';
import type { BodyTable } from './traffic-bodies';
import type { createPen } from './traffic-pen';
import { RIBBON_STEP_M } from './traffic-ribbon';

import type { TrafficGraph } from './traffic-graph';
import type { Route } from './traffic-route';

// A directed end identifies the street *and* the blocked approach. A queue
// on the outbound lane must not block the returning lane of the same road.
const CLOSURE_S = 35;
const NODE_LIMIT = 96;
export class Detours {
  now = 0;
  private readonly until: Float64Array;
  constructor(private readonly graph: TrafficGraph) {
    this.until = new Float64Array(2 * graph.edges.length);
  }
  blocked(end: number) {
    return this.until[end]! > this.now;
  }
  close(end: number) {
    this.until[end] = this.now + CLOSURE_S;
  }

  // Only on a confirmed blockage. Find a short legal loop around it, back to
  // the far junction. Bound work even if the closure disconnects the graph.
  rejoin(route: Route, start: number, closed: number) {
    const edge = this.graph.edges[closed >> 1]!;
    const goal = closed & 1 ? edge.from : edge.to;
    const path = route.detour;
    path.length = 0;
    const queue = [start];
    const via = new Map([[start, -1]]);
    for (let i = 0; i < queue.length && i < NODE_LIMIT; i++) {
      const node = queue[i]!;
      if (node === goal) {
        let at = node;
        while (at !== start) {
          const end = via.get(at)!;
          path.push(end);
          const road = this.graph.edges[end >> 1]!;
          at = end & 1 ? road.to : road.from;
        }
        return;
      }
      for (const end of this.graph.nodes[node]!.ends) {
        if (this.blocked(end)) continue;
        const road = this.graph.edges[end >> 1]!;
        if (road.oneWay && end & 1) continue;
        const next = end & 1 ? road.from : road.to;
        if (via.has(next)) continue;
        via.set(next, end);
        queue.push(next);
      }
    }
  }
}

const QUEUE_S = 7,
  TURN_BACK_S = 13,
  PERSON_S = 30;

// Follow actual stopped leaders, not the number of cars nearby. A red light,
// crossing barrier, person or bus at a stop is not evidence of a closed street.
function queueTail(car: TrafficCar, cars: readonly TrafficCar[], bodies: BodyTable) {
  let head = car;
  for (let depth = 1; depth <= cars.length; depth++) {
    if (head.yielding || head.wait < 2 || head.currentSpeed > 0) return false;
    if (head.blocker === FENCE_BLOCKER || bodies.loose[head.blocker] === 1) {
      if (depth < 3) return false;
      return !cars.some(c => c.active && c.wait > 0 && cars[c.blocker] === car);
    }
    const next = cars[head.blocker];
    if (!next || !next.active || next === car) return false;
    head = next;
  }
  return false;
}

export function createRecovery(
  graph: TrafficGraph,
  pen: ReturnType<typeof createPen>,
  cars: TrafficCar[],
  bodies: BodyTable,
) {
  let last = -Infinity;
  return (car: TrafficCar) => {
    const { route, ribbon, blocker } = car;
    if (
      route.bus ||
      car.yielding ||
      car.currentSpeed > 0 ||
      car.wait < QUEUE_S ||
      pen.detours.now - last < 0.6
    )
      return false;
    const person = blocker === PERSON_BLOCKER;
    const front = blocker === FENCE_BLOCKER || bodies.loose[blocker] === 1;
    if (person || front) {
      if (car.wait < (person ? PERSON_S : TURN_BACK_S) * route.pace) return false;
    } else if (!queueTail(car, cars, bodies)) return false;
    const index = Math.floor(car.travel / RIBBON_STEP_M);
    const road = graph.edges[ribbon.edge(index)];
    if (!road || road.oneWay) return false;
    // Do not swing across a car coming the other way. Normal braking and
    // contact checks still apply to every step along the new arc.
    const hx = ribbon.hx(index),
      hz = ribbon.hz(index);
    for (let i = 0; i < bodies.count; i++) {
      if (cars[i] === car || !Number.isFinite(bodies.x[i])) continue;
      const dx = bodies.x[i]! - car.x,
        dz = bodies.z[i]! - car.z;
      const across = dx * hz - dz * hx;
      if (Math.abs(across - 2 * road.laneM) > bodies.halfWidth[i]! + 1.35) continue;
      const along = dx * hx + dz * hz;
      const closing = -(hx * bodies.vx[i]! + hz * bodies.vz[i]!);
      if (
        along > -4 - bodies.halfLength[i]! &&
        along < 4 + bodies.halfLength[i]! + Math.max(0, closing) * 2.4
      )
        return false;
    }
    if (!pen.turnBack(route, ribbon, index)) return false;
    car.wait = 0;
    last = pen.detours.now;
    if (!person) {
      const closed = route.edge * 2 + (route.direction === 1 ? 0 : 1);
      pen.detours.close(closed);

      pen.detours.rejoin(route, route.direction === 1 ? road.from : road.to, closed);
    }
    car.promised = Math.min(car.promised, route.junctionEnd);
    return true;
  };
}
