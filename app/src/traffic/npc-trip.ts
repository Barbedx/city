// The same person and errand pass from a car seat to the pavement. The traffic
// slot only supplies a vehicle; it must not retain a reference after takeover.
import { townNpc, type TownNpc } from '../render/pedestrian-errand';
import { trafficDriverId } from './car-cabin';
import type { TrafficGraph } from './traffic-graph';
import type { Route } from './traffic-route';
import type { TrafficCar } from './traffic-car';
import { FENCE_BLOCKER } from './traffic-car';
import { RIBBON_STEP_M } from './traffic-ribbon';
import type { BodyTable } from './traffic-bodies';

export type { TownNpc } from '../render/pedestrian-errand';
const TRIP_M = 320,
  MAX_STREETS = 10;
export function driverTrip(
  index: number,
  graph: TrafficGraph,
  edge: number,
  dir: number,
  along: number,
): TownNpc {
  const id = trafficDriverId(index);
  const npc = townNpc(id, 'man', false, index);
  const { plan } = npc;
  if (plan.goal === 'stroll') plan.goal = id % 2 ? 'shopping' : 'meeting';
  const road = graph.edges[edge]!;
  const node = dir === 1 ? road.to : road.from;
  plan.destination = { ...point(graph, node), node };
  plan.remaining = dir === 1 ? road.length - along : along;
  return npc;
}
function point(graph: TrafficGraph, node: number) {
  const { x, z } = graph.nodes[node]!;
  return { x, z };
}

/** Plan several legal turns ahead using the same weights as the traffic pen. */
export function planDrive(
  graph: TrafficGraph,
  route: Route,
  choose: (node: number, arrived: number) => { end: number; seed: number },
) {
  const plan = route.npc?.plan;
  if (!plan?.destination || route.bus) return;
  let node = plan.destination.node;
  let arrived = route.edge * 2 + (route.direction === 1 ? 1 : 0);
  const path = route.itinerary;
  for (let i = 0; i < MAX_STREETS && plan.remaining < TRIP_M; i++) {
    const step = choose(node, arrived);
    const { end } = step;
    if (end < 0) break;
    const road = graph.edges[end >> 1]!;
    node = end & 1 ? road.from : road.to;
    arrived = end ^ 1;
    path.push(step);
    plan.remaining += road.length;
  }
  path.reverse();
  plan.destination = { ...point(graph, node), node };
}

const NOTICE_M = 160,
  QUEUE_S = 4,
  CHAIN = 3;
/** Check the outgoing lane at the last turn before committing. No global
 * knowledge of queues on other streets, and no detour for an ordinary red. */
export function visibleBlockage(
  cars: readonly TrafficCar[],
  bodies: BodyTable,
  end: number,
  x: number,
  z: number,
) {
  for (const car of cars) {
    if (!car.active || Math.hypot(car.x - x, car.z - z) > NOTICE_M) continue;
    const k = Math.floor(car.travel / RIBBON_STEP_M);
    if (car.ribbon.edge(k) !== end >> 1 || car.ribbon.direction(k) !== (end & 1 ? -1 : 1)) continue;
    if (car.wrecked) return true;
    let head: TrafficCar | undefined = car;
    for (let i = 0; i < CHAIN && head; i++) {
      if (head.yielding || head.wait < QUEUE_S || head.currentSpeed > 0) break;
      if (
        head.blocker === FENCE_BLOCKER ||
        bodies.loose[head.blocker] === 1 ||
        cars[head.blocker]?.wrecked
      )
        return true;
      head = cars[head.blocker];
      if (
        i === CHAIN - 1 &&
        head?.active &&
        head.wait >= QUEUE_S &&
        !head.yielding &&
        head.blocker >= 0
      )
        return true;
    }
  }
  return false;
}
