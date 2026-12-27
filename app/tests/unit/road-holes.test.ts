import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { holeBlow } from '../../src/drive/hole-ride';
import {
  createRoadHoles,
  DEEPEST_HOLE_M,
  SPOT_CELL_M,
  type RoadHole,
  type RoadHoles,
} from '../../src/drive/potholes';

mock.module('../../src/drive/drive-hud', () => ({
  createDriveHud: () => ({ update() {}, setActive() {}, dispose() {} }),
}));
const { createDriveMode } = await import('../../src/drive/drive');

const globals = globalThis as Record<string, unknown>;
const realDocument = globals.document;
const engines: NullEngine[] = [];
beforeEach(() => {
  globals.document = {
    createElement: () => ({ style: {}, append() {}, remove() {} }),
    body: { append() {} },
    addEventListener() {},
    removeEventListener() {},
  };
});
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
  if (realDocument === undefined) delete globals.document;
  else globals.document = realDocument;
});

const LENGTH_M = 6000;
const surface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: -9000, z0: -9000, cell: 18000, n: 1, heights: [[0, 0], [0, 0]] },
  buildings: [],
  roads: [['residential', [[0, 0], [LENGTH_M, 0]]]] as [string, number[][]][],
}; // prettier-ignore
const asphalt = () => 'asphalt' as const;

function allOf(holes: RoadHoles): RoadHole[] {
  const found: RoadHole[] = [];
  for (let i = -5; i < LENGTH_M / SPOT_CELL_M + 5; i++)
    for (let j = -5; j < 5; j++) {
      const hole = holes.inCell(i, j);
      if (hole) found.push(hole);
    }
  return found;
}

describe('potholes of the asphalt', () => {
  test('lie where the wheels go, the same every time', () => {
    const holes = createRoadHoles(surface, [], asphalt);
    const found = allOf(holes);
    expect(found.length).toBeGreaterThan(100);
    expect(allOf(createRoadHoles(surface, [], asphalt))).toEqual(found);
    for (const { x, z, radius, depth } of found) {
      expect(Math.abs(z)).toBeLessThan(3);
      // The game begins on whole asphalt.
      expect(Math.hypot(x, z)).toBeGreaterThan(75);
      expect(holes.depthAt(x, z)).toBe(depth);
      expect(holes.depthAt(x + radius * 0.99, z)).toBe(depth);
      expect(holes.depthAt(x + radius * 1.01, z)).toBe(0);
    }
  });

  test('some stretches are much worse than others', () => {
    const counts = Array.from({ length: LENGTH_M / 48 }, () => 0);
    for (const { x } of allOf(createRoadHoles(surface, [], asphalt))) counts[Math.floor(x / 48)]!++;
    counts.sort((a, b) => a - b);
    expect(counts[Math.floor(counts.length * 0.5)]).toBeLessThan(2);
    expect(counts[Math.floor(counts.length * 0.95)]).toBeGreaterThan(3);
  });

  test('stay off dirt roads, bridges, speed bumps and raised crossings', () => {
    expect(allOf(createRoadHoles(surface, [], () => 'dirt'))).toEqual([]);
    const bridges = [[4, -10, 0, 1, LENGTH_M + 10, 0, 1]];
    expect(allOf(createRoadHoles({ ...surface, bridges }, [], asphalt))).toEqual([]);
    const [first] = allOf(createRoadHoles(surface, [], asphalt));
    const bumps = [[first!.x, first!.z, 1, 3, 0]];
    expect(allOf(createRoadHoles({ ...surface, bumps }, [], asphalt))).not.toContainEqual(first);
  });
});

/** Drives north over one hole under the left wheels; without a hole when `depth` is 0. */
function pass(speed: number, depth: number) {
  const engine = new NullEngine();
  engines.push(engine);
  const hole = { x: -0.75, z: -200, radius: 0.5, depth };
  const holes: RoadHoles = {
    inCell: () => hole,
    depthAt: (x, z) => (Math.hypot(x - hole.x, z - hole.z) <= hole.radius ? hole.depth : 0),
  };
  const thumps: number[] = [];
  const car = createDriveMode(new Scene(engine), surface, undefined, undefined, null, {
    onBump: thump => thumps.push(thump),
    ...(depth > 0 ? { holes } : {}),
  });
  car.place(0, 0, 0);
  car.setActive(true);
  const rest = car.pose().y;
  let up = 0;
  let roll = 0;
  for (let i = 0; i < 6000 && car.pose().z > -230; i++) {
    car.update(1 / 60, car.motion().travel < speed ? 1 : 0, 0, false);
    up = Math.max(up, car.pose().y - rest);
    roll = Math.max(roll, Math.abs(car.motion().roadRoll ?? 0));
  }
  return { up, roll, thumps, end: car.pose(), speed: car.motion().travel };
}

describe('a wheel in a hole', () => {
  test('the blow grows with the speed and the depth', () => {
    expect(holeBlow(DEEPEST_HOLE_M, 1)).toBe(0);
    expect(holeBlow(DEEPEST_HOLE_M, 30)).toBe(1);
    expect(holeBlow(0.05, 15)).toBeLessThan(holeBlow(0.1, 15));
    const slow = pass(4, 0.14);
    const fast = pass(16, 0.14);
    const shallow = pass(16, 0.05);
    expect(fast.up).toBeGreaterThan(slow.up * 3);
    expect(fast.up).toBeGreaterThan(shallow.up * 2);
    expect(fast.up).toBeGreaterThan(0.04);
    expect(fast.up).toBeLessThan(0.25);
  });

  test('tilts the car towards the hole, thumps for each axle and settles again', () => {
    const { roll, thumps, end } = pass(10, 0.14);
    expect(roll).toBeGreaterThan(0.015);
    expect(thumps).toHaveLength(2);
    expect(end.y).toBeCloseTo(pass(10, 0).end.y, 2);
    expect(end.x).toBeCloseTo(0, 6);
  });

  test('a car without holes drives as before', () => {
    const { up, roll, thumps } = pass(16, 0);
    expect(up).toBeCloseTo(0, 6);
    expect(roll).toBe(0);
    expect(thumps).toEqual([]);
  });
});
