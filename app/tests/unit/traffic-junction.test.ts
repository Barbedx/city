import { expect, test } from 'bun:test';
import { createTrafficCar, NO_BLOCKER, SIGNAL_BLOCKER } from '../../src/traffic/traffic-car';
import { createDriver } from '../../src/traffic/traffic-driver';
import { BodyTable } from '../../src/traffic/traffic-bodies';
import { readJunction } from '../../src/traffic/traffic-junction';
import { RIBBON_STEP_M } from '../../src/traffic/traffic-ribbon';

function approach(edge: number, hx: number, hz: number, rank = 2) {
  const car = createTrafficCar(edge, 0);
  car.active = true;
  car.travel = 4;
  car.route.junctionEnd = 1;
  Object.assign(car.route.junctions[0]!, { enter: 9, exit: 18, zone: 0, edge, rank, signal: 0 });
  for (let i = 0; i < 20; i++) {
    const d = (i - 9) * RIBBON_STEP_M;
    car.ribbon.push(hx * d, hz * d, hx, hz, 10, 5);
  }
  return car;
}

test('equal streets give way to the right even when the car on the left arrived first', () => {
  const north = approach(0, 0, -1);
  const west = approach(1, -1, 0);
  west.arrival = 1;
  const cars = [north, west];
  const out = { room: 0, yieldTo: NO_BLOCKER };
  readJunction(cars, 0, 2, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(1);
  readJunction(cars, 1, 2, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(NO_BLOCKER);
  north.route.junctions[0]!.rank = 3;
  readJunction(cars, 1, 2, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(0);
});

test('a long wait does not open a blocked exit', () => {
  const car = approach(0, 0, -1);
  car.wait = 20;
  const out = { room: 0, yieldTo: NO_BLOCKER };
  readJunction([car], 0, 21, 1, 19, out);
  expect(out.yieldTo).toBe(1);
  expect(out.room).toBeLessThan(3);
  readJunction([car], 0, 22, 1, 30, out);
  expect(out.room).toBe(Infinity);
});

test('a slow driver keeps yielding through the last step of braking', () => {
  const waiting = approach(0, 0, -1);
  const crossing = approach(1, -1, 0);
  crossing.promised = 1;
  waiting.yielding = true;
  // A 12 Hz update left 9 cm to the stop and 49 cm to the junction.
  waiting.travel = 9 - waiting.length / 2 - 0.49;
  waiting.currentSpeed = 1.03;
  const out = { room: 0, yieldTo: NO_BLOCKER };
  readJunction([waiting, crossing], 0, 20, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(1);
  expect(out.room).toBeCloseTo(0.09, 5);
  expect(waiting.promised).toBe(0);
});

test('a car too close to stop before the crossing keeps its priority', () => {
  const fast = approach(0, 0, -1);
  fast.currentSpeed = 12;
  const out = { room: 0, yieldTo: NO_BLOCKER };
  readJunction([fast, approach(1, -1, 0)], 0, 20, NO_BLOCKER, Infinity, out);
  expect(fast.promised).toBe(1);
  expect(out.room).toBe(Infinity);
});

function waitingGroup(cars: ReturnType<typeof approach>[]) {
  const bodies = new BodyTable(cars.length);
  const drive = createDriver();
  const world = { cars, bodies, now: 10, obstacles: null, walker: null, rules: null, people: null };
  const [a, b] = cars;
  a!.wait = 5;
  a!.blocker = 1;
  b!.blocker = 0;
  return { bodies, step: () => drive(world, 0, 1 / 24) };
}

test('breaking a tie at the line still respects a third car already crossing', () => {
  const north = approach(0, 0, -1);
  const west = approach(1, -1, 0, 3);
  const crossing = approach(2, -1, 0);
  north.travel = 9 - north.length / 2 - 0.4;
  north.yielding = west.yielding = true;
  crossing.promised = 1;
  const { step } = waitingGroup([north, west, crossing]);
  expect(step()).toBe(0);
  expect(north.promised).toBe(0);
  expect(north.blocker).toBe(2);
  crossing.active = false;
  for (let i = 0; i < 5; i++) step();
  expect(north.promised).toBe(1);
});

test('a long wait never lets a driver drive through a physical blocker', () => {
  const east = approach(0, 1, 0);
  const west = approach(1, -1, 0);
  east.route.junctionEnd = west.route.junctionEnd = 0;
  east.travel = 9 * RIBBON_STEP_M;
  east.yaw = -Math.PI / 2;
  west.yaw = Math.PI / 2;
  west.x = 5;
  const { bodies, step } = waitingGroup([east, west]);
  bodies.set(0, east);
  bodies.set(1, west);
  bodies.count = 2;
  for (let i = 0; i < 5; i++) expect(step()).toBe(0);
  bodies.empty(1);
  expect(step()).toBeGreaterThan(0);
});

test('green after a red stop gives way to cars still clearing a junction', () => {
  const waiting = approach(0, 0, -1, 3);
  const crossing = approach(1, -1, 0, 2);
  // A turn starts just before this stop line. Both had permission from
  // different phases, but only one has kept moving.
  waiting.travel = 9 - waiting.length / 2 + 0.69;
  waiting.blocker = SIGNAL_BLOCKER;
  waiting.promised = crossing.promised = 1;
  crossing.currentSpeed = 5;
  const out = { room: 0, yieldTo: NO_BLOCKER };
  const cars = [waiting, crossing];
  readJunction(cars, 0, 11, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(1);
  expect(out.room).toBe(0);
  expect(waiting.promised).toBe(0);
  waiting.blocker = 1;
  crossing.travel = 18 + crossing.length / 2 + 1;
  readJunction(cars, 0, 13, NO_BLOCKER, Infinity, out);
  expect(out.room).toBe(Infinity);
  expect(waiting.promised).toBe(1);
});

test('opposing left turns fit two small cars but the corners of a bus swing wide', () => {
  // The closest point falls between 1.5 m samples. The centrelines
  // are 2.64 m apart there but the closest pair of samples is 2.76 m.
  const turns = [approach(0, 1, 0), approach(1, -1, 0)];
  for (const [index, car] of turns.entries()) {
    const sign = index === 0 ? 1 : -1;
    const radius = index === 0 ? 10.24 : 15.73;
    car.ribbon.clear();
    Object.assign(car.route.junctions[0]!, { enter: 9, exit: 21, signal: -1 });
    for (let i = 0; i < 20; i++) {
      const t = ((i - 10.25) * RIBBON_STEP_M) / radius;
      car.ribbon.push(
        sign * radius * Math.sin(t),
        sign * (1.32 + radius * (1 - Math.cos(t))),
        sign * Math.cos(t),
        sign * Math.sin(t),
        5,
        5,
      );
    }
  }
  const other = turns[1]!;
  other.promised = 1;
  const out = { room: 0, yieldTo: NO_BLOCKER };
  readJunction(turns, 0, 20, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(NO_BLOCKER);
  // Inster and Bogdan body dimensions.
  turns[0]!.length = 3.854;
  turns[0]!.width = 1.88;
  other.length = 7.515;
  other.width = 2.332;
  readJunction(turns, 0, 20, NO_BLOCKER, Infinity, out);
  expect(out.yieldTo).toBe(1);
});
