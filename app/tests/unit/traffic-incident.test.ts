import { expect, test } from 'bun:test';
import { createTrafficPath } from '../../src/traffic/traffic-path';
import { BodyTable } from '../../src/traffic/traffic-bodies';

const view = { x: 500, z: 7, hx: 0, hz: -1 };
const dt = 1 / 30;
const hit = { vx: 0, vz: 0, spin: 0, damage: 0.72 };
function accident(count: number) {
  const path = createTrafficPath(
    {
      terrain: {
        x0: -2000,
        z0: -2000,
        cell: 5000,
        n: 1,
        heights: [
          [0, 0],
          [0, 0],
        ],
      },
      roads: [
        [
          'residential',
          [
            [0, 0],
            [1800, 0],
          ],
        ],
      ],
    },
    count,
  );
  path.place(0, 0, 500);
  const bus = path.cars[0]!;
  bus.route.bus = true;
  bus.length = 8;
  bus.width = 2.45;
  path.crash(0, hit);
  return path;
}

test('a watched bus wreck is lifted and hauled off and the blocked lane reopens', () => {
  const path = accident(2);
  const [bus, behind] = [path.cars[0]!, path.cars[1]!];
  path.place(1, 0, 485);
  behind.route.bus = true;
  let lifted = false,
    hauled = false,
    stopped = false;
  for (let i = 0; i < 120 / dt; i++) {
    path.update(dt, view);
    if (bus.active && bus.x > 510 && bus.damage > 0) hauled = true;
    if (bus.active && bus.y > 0.4) lifted = true;
    if (behind.x < 500 && behind.currentSpeed === 0) stopped = true;
  }
  expect(stopped).toBeTrue();
  expect(hauled).toBeTrue();
  expect(lifted).toBeTrue();
  expect(bus.absent).toBeTrue();
  expect(behind.x).toBeGreaterThan(520);
});

test('drivers borrow a clear oncoming lane one at a time and return before recovery', () => {
  const path = accident(3);
  path.place(1, 0, 469);
  path.place(2, 0, 446);
  const bodies = new BodyTable(3);
  const passed = new Set<number>();
  for (let i = 0; i < 25 / dt; i++) {
    path.update(dt, view);
    bodies.fill(path.cars, 900, null, undefined, null);
    let borrowers = 0;
    for (const j of [1, 2]) {
      const car = path.cars[j]!;
      if (car.z < 0) borrowers++;
      if (car.z < 0 && Math.abs(car.x - 500) < 2) passed.add(j);
      if (bodies.overlap(j, 0) || bodies.overlap(1, 2) || borrowers > 1)
        throw new Error(`conflict at ${i * dt}`);
    }
  }
  expect(passed.size).toBe(2);
  for (const car of path.cars.slice(1)) {
    expect(car.x).toBeGreaterThan(530);
    expect(car.z).toBeCloseTo(1.9);
  }
});

test('a patrol already at the scene prevents a second dispatch but not the tow', () => {
  const path = accident(2);
  path.place(1, 0, 488);
  const patrol = path.cars[1]!;
  patrol.police = true;
  patrol.currentSpeed = 0;
  patrol.stopForPassenger = true;
  const bus = path.cars[0]!;
  for (let i = 0; i < 25 / dt; i++) path.update(dt, view);
  expect(bus.incident?.vehicle).toBeNull();
  for (let i = 0; i < 30 / dt; i++) path.update(dt, view);
  expect(bus.incident?.vehicle?.tow).toBeTrue();
});

test('no borrowing a one-way street or cutting off an approaching driver', () => {
  for (const oneWay of [true, false]) {
    const path = accident(oneWay ? 2 : 3);
    path.graph.edges[0]!.oneWay = oneWay;
    path.place(1, 0, 472);
    if (!oneWay) path.place(2, 0, 519, -1);
    for (let i = 0; i < 4 / dt; i++) path.update(dt, view);
    expect(path.cars[1]!.ribbon.passEnd).toBe(0);
    expect(path.cars[1]!.z).toBeCloseTo(1.9);
  }
});

test('a blocked recovery stops short of a person and still frees the fleet slot by two minutes', () => {
  const path = accident(1),
    bus = path.cars[0]!;
  const walker = { x: 516, y: 0, z: 1.9 };
  let closest = Infinity;
  for (let i = 0; i < 120 / dt; i++) {
    path.update(dt, view, walker);
    const vehicle = bus.incident?.vehicle;
    if (vehicle) closest = Math.min(closest, vehicle.x - vehicle.length / 2 - walker.x);
  }
  expect(closest).toBeGreaterThan(0.7);
  expect(closest).toBeLessThan(2);
  expect(bus.absent).toBeTrue();
});

test('pause and reusing a traffic slot never advance or inherit a callout', () => {
  const path = accident(1),
    bus = path.cars[0]!;
  for (let i = 0; i < 20 / dt; i++) path.update(dt, view);
  expect(bus.incident?.vehicle?.tow).toBeFalse();
  const age = bus.incident!.age;
  path.update(0, view);
  expect(bus.incident!.age).toBe(age);
  path.place(0, 0, 500);
  expect(bus.incident).toBeUndefined();
  expect(bus.wrecked).toBeFalse();
});

test('repeated street snapshots do not keep restarting the response', () => {
  const path = accident(1);
  for (let n = 0; n < 10; n++) {
    for (let i = 0; i < 2 / dt; i++) path.update(dt, view);
    path.street.restore(path.street.capture(), 0);
  }
  expect(path.cars[0]!.incident?.vehicle?.tow).toBeFalse();
});
