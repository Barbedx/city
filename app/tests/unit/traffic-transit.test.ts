import { expect, test } from 'bun:test';
import { buildTrafficGraph } from '../../src/traffic/traffic-graph';
import { readJunction } from '../../src/traffic/traffic-junction';
import { junctionAt } from '../../src/traffic/traffic-route';
import { BodyTable } from '../../src/traffic/traffic-bodies';
import { createTrafficCar } from '../../src/traffic/traffic-car';
import { poseOnRibbon } from '../../src/traffic/traffic-pose';
import { RIBBON_STEP_M } from '../../src/traffic/traffic-ribbon';

test('a turning minibus sees a stopped car inside the turn before its own rear corner hits', () => {
  // The sampled bend south of the station. Both centres stay clear but
  // the long body's rear corner sweeps 18 cm into the other footprint.
  const van = createTrafficCar(0, 0),
    car = createTrafficCar(1, 1);
  Object.assign(van, {
    length: 7.515,
    width: 2.332,
    travel: 5.4,
    cameraDistance: 0,
    absent: false,
    active: true,
  });
  Object.assign(car, {
    x: -5.615,
    z: -5.85,
    yaw: 2.817,
    length: 4.521,
    width: 1.923,
    cameraDistance: 0,
    absent: false,
    active: true,
  });
  const road = [
    [5.104, -1.751],
    [3.685, -1.264],
    [2.266, -0.777],
    [0.847, -0.291],
    [-0.572, 0.196],
    [-2.013, 0.069],
    [-2.97, -1.047],
    [-2.733, -2.497],
    [-2.255, -3.919],
    [-1.777, -5.341],
    [-1.3, -6.763],
    [-0.822, -8.185],
    [-0.344, -9.607],
  ] as const;
  for (const [k, [x, z]] of road.entries()) {
    const [u, v] = road[k + 1] ?? road[k]!;
    van.ribbon.push(x, z, (u - x) / RIBBON_STEP_M, (v - z) / RIBBON_STEP_M, 3, 0);
  }
  const table = new BodyTable(2);
  const out = { slot: -1, gap: 0, speed: 0, shift: 0 };

  function at(travel: number) {
    van.travel = travel;
    poseOnRibbon(van);
    table.fill([van, car], 450, null, [], null);
    table.ahead(0, van.ribbon, van.travel + van.length / 2, 0, out);
  }
  at(5.4);
  expect(out.slot).toBe(1);
  expect(out.gap).toBeGreaterThan(1.5);
  expect(out.gap).toBeLessThan(3.2);
  at(8.15);
  expect(table.overlap(0, 1)).toBe(false);
  expect(out.gap).toBe(0);
  at(8.8);
  expect(table.overlap(0, 1)).toBe(true);
});

test('a left turn yields to the oncoming scheduled bus, then releases the crossing', () => {
  const car = createTrafficCar(0, 0);
  Object.assign(car, {
    width: 1.9,
    length: 4.6,
    currentSpeed: 4,
    travel: 10,
    cameraDistance: 0,
    absent: false,
    active: true,
  });
  for (let i = 0; i < 31; i++) {
    const d = i * RIBBON_STEP_M;
    car.ribbon.push(Math.min(d, 22), Math.min(0, 22 - d), d < 22 ? 1 : 0, d < 22 ? 0 : -1, 12, 1);
  }
  Object.assign(junctionAt(car.route, 0), { enter: 17, exit: 31, signal: -1 });
  car.route.junctionEnd = 1;
  const table = new BodyTable(2);
  const out = { room: Infinity, yieldTo: -1 };
  const bus = { x: 40, z: -4, yaw: Math.PI / 2, length: 10.5, width: 2.5, vx: -7 };
  function scan() {
    table.fill([car], 450, null, [bus], null);
    readJunction([car], 0, 2, -1, Infinity, out, false, table);
  }
  scan();
  expect(out.yieldTo).toBe(1);
  expect(out.room).toBeGreaterThan(0);
  expect(out.room).toBeLessThan(6);
  bus.x = 3;
  scan();
  expect(out.room).toBe(Infinity);
});

test('the railway station loop carries local traffic in both directions', () => {
  const graph = buildTrafficGraph({
    roads: [
      [
        'residential',
        [
          [0, 0],
          [100, 0],
          [120, 0],
          [210, 0],
        ],
      ],
      [
        'residential',
        [
          [100, 0],
          [100, 50],
          [120, 50],
        ],
      ],
      [
        'residential',
        [
          [120, 50],
          [120, 0],
        ],
      ],
    ],
    roadIds: ['osm/164609400', 'osm/199420381', 'osm/1154728889'],
  });
  const local = graph.edges.filter(e => e.points.some(p => p.z > 0));
  expect(local).toHaveLength(2);
  for (const e of local) {
    expect(e.oneWay).toBe(false);
    expect(e.quiet).toBe(true);
  }
  const through = graph.edges.find(
    e => e.points[0]?.x === 100 && e.points[1]?.x === 120 && e.points[1]?.z === 0,
  );
  expect(through?.quiet).toBe(false);
});
