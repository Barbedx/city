import { expect, test } from 'bun:test';
import { createTrafficPath } from '../../src/traffic/traffic-path';
import { Detours } from '../../src/traffic/traffic-detours';
import { createRoute } from '../../src/traffic/traffic-route';
const scene = {
  terrain: {
    x0: -5000,
    z0: -5000,
    cell: 10000,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  },
  roads: [
    [
      [0, 0],
      [100, 0],
    ],
    [
      [100, 0],
      [180, 0],
    ],
    [
      [0, 0],
      [0, 45],
      [100, 45],
      [100, 0],
    ],
  ].map(ps => ['residential', ps]),
};
const view = { x: 64, z: 4 };
function jam(n: number) {
  const path = createTrafficPath(scene, n, {
    fences: (_x, _z, _r, visit) =>
      visit({ cx: 81, cz: 0, ux: 0, uz: 1, vx: 1, vz: 0, hu: 5, hv: 0.07 }),
  });
  path.cars.forEach((_, i) => path.place(i, 0, 58 - 10 * i));
  return path;
}
test('a barrier diverts a queue via the parallel street, not through the fence', () => {
  const path = jam(5);
  const loop = new Set<number>();
  let reunited = false,
    clearance = Infinity;
  for (let j = 0; j < 100 * 30; j++) {
    path.update(1 / 30, view);
    path.cars.forEach((car, i) => {
      if (car.z > 35) loop.add(i);
      if (car.x > 115 && loop.has(i)) reunited = true;
      if (Math.abs(car.z) < 5) {
        const half =
          (Math.abs(Math.sin(car.yaw)) * car.length + Math.abs(Math.cos(car.yaw)) * car.width) / 2;
        clearance = Math.min(clearance, Math.abs(car.x - 81) - half - 0.07);
      }
    });
  }
  expect(loop.size).toBe(5);
  expect(reunited).toBeTrue();
  expect(clearance).toBeGreaterThan(0);
});

test('tail turns first when a stopped lead car cannot turn across a standing vehicle', () => {
  const path = jam(4);
  const lead = path.cars[0]!,
    tail = path.cars[3]!;
  const opposing = { x: 76, z: -1.9, yaw: Math.PI / 2, length: 4.5, width: 2 };
  let turned = false;
  for (let i = 0; i < 28 * 30; i++) {
    path.update(1 / 30, view, null, opposing);
    if (tail.z < 0) {
      turned = true;
      break;
    }
  }
  expect(turned).toBeTrue();
  expect(lead.z).toBeGreaterThan(1);
  expect(lead.currentSpeed).toBe(0);
});

test('closures expire, and a one-way detour is legal in just one direction', () => {
  const graph = jam(1).graph;
  graph.edges[2]!.oneWay = true;
  const plan = new Detours(graph),
    route = createRoute(1);
  plan.close(0);
  plan.rejoin(route, 0, 0);
  expect(route.detour).toEqual([4]);
  expect(plan.blocked(1)).toBeFalse();
  plan.close(1);
  plan.rejoin(route, 1, 1);
  expect(route.detour).toEqual([]);
  plan.now = 40;
  expect(plan.blocked(0)).toBeFalse();
});

test('stopped behind a crossing arm, even a long queue waits for the train', () => {
  const path = createTrafficPath(scene, 4);
  path.cars.forEach((_, i) => path.place(i, 0, 58 - 10 * i));
  let down = true;
  path.setObstacles({
    forEachArm: (_a, _b, _c, _d, visit) => visit(0, 'crossing', 81, -6, 81, 6, down),
    onDeck: () => false,
  });
  for (let i = 0; i < 40 * 30; i++) path.update(1 / 30, view);
  for (const car of path.cars) {
    expect(car.currentSpeed).toBe(0);
    expect(car.z).toBeGreaterThan(1);
  }
  down = false;
  for (let i = 0; i < 4 * 30; i++) path.update(1 / 30, view);
  expect(path.cars[0]!.x).toBeGreaterThan(81);
});
