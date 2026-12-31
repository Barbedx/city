import { expect, test } from 'bun:test';
import { driverTrip, visibleBlockage } from '../../src/traffic/npc-trip';
import { createPen } from '../../src/traffic/traffic-pen';
import { buildTrafficGraph } from '../../src/traffic/traffic-graph';
import { createTrafficCar, FENCE_BLOCKER, SIGNAL_BLOCKER } from '../../src/traffic/traffic-car';
import { BodyTable } from '../../src/traffic/traffic-bodies';
const graph = buildTrafficGraph({
  roads: [
    [
      'primary',
      [
        [-200, 0],
        [0, 0],
        [200, 0],
      ],
    ],
    [
      'residential',
      [
        [0, 0],
        [0, 200],
      ],
    ],
  ],
});
test('a planned commute has an address beyond the next intersection', () => {
  const car = createTrafficCar(1, 0);
  const npc = driverTrip(0, graph, 0, 1, 100);
  car.route.npc = npc;
  createPen(graph).place(car.route, car.ribbon, 0, 100, 1, 0);
  expect(car.route.itinerary.length).toBeGreaterThan(0);
  const exit = car.route.itinerary.at(-1)!.end;
  expect(npc.plan.destination?.node).toBe(graph.edges[exit >> 1]!.to);
});
test('a stopped car 140 metres away signals debris but not an ordinary red light', () => {
  const car = createTrafficCar(1, 0);
  car.travel = createPen(graph).place(car.route, car.ribbon, 1, 140, 1, 0);
  Object.assign(car, {
    x: 140,
    z: 2,
    active: true,
    currentSpeed: 0,
    wait: 8,
    blocker: SIGNAL_BLOCKER,
  });
  const table = new BodyTable(3);
  const sees = (end: number) => visibleBlockage([car], table, end, 0, 0);
  expect(sees(2)).toBe(false);
  car.blocker = FENCE_BLOCKER;
  expect(sees(2)).toBe(true);
  expect(sees(3)).toBe(false);
  car.x = 190;
  expect(sees(2)).toBe(false);
});

test('planning beyond a nearby destination does not prematurely send the driver elsewhere', () => {
  const car = createTrafficCar(2, 0);
  const npc = driverTrip(0, graph, 0, 1, 180);
  car.route.npc = npc;
  const first = npc.plan.destination;
  const pen = createPen(graph);
  pen.place(car.route, car.ribbon, 0, 180, 1, 0);
  const goal = npc.plan.destination;
  expect(goal).not.toEqual(first);
  for (let i = 0; i < 130; i++) pen.extend(car.route, car.ribbon);
  expect(car.route.arrivals.length).toBeGreaterThan(0);
  expect(npc.plan.destination).toEqual(goal);
});
