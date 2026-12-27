import { createRoadRules } from '../../src/traffic/road-rules';
import { expect, test } from 'bun:test';
import { createTrafficPath, VISIBLE_RADIUS_M } from '../../src/traffic/traffic-path';

function convoy() {
  const path = createTrafficPath(
    {
      terrain: {
        x0: 0,
        z0: 0,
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
            [5000, 0],
          ],
        ],
      ],
    },
    2,
  );
  path.place(0, 0, VISIBLE_RADIUS_M + 1);
  path.place(1, 0, VISIBLE_RADIUS_M - 20);
  const lead = path.cars[0]!,
    following = path.cars[1]!;
  const run = (x: number) => {
    for (let i = 0; i < 240; i++) path.update(1 / 24, { x, z: 0 });
  };
  return { path, lead, following, run };
}

test('a driver stops behind a car frozen just outside the active area', () => {
  const { lead, following, run } = convoy();
  const parked = lead.x;
  run(0);
  expect(lead.active).toBe(false);
  expect(lead.x).toBe(parked);
  expect(lead.x - following.x).toBeGreaterThan((lead.length + following.length) / 2);
  expect(following.currentSpeed).toBe(0);
  const stopped = following.x;
  run(100);
  expect(lead.active).toBe(true);
  expect(following.x).toBeGreaterThan(stopped);
  expect(lead.x - following.x).toBeGreaterThan((lead.length + following.length) / 2);
});

test('a removed car leaves no invisible obstacle at the boundary', () => {
  const { lead, following, run } = convoy();
  lead.absent = true;
  run(100);
  expect(following.x).toBeGreaterThan(lead.x);
});

test('a relocated driver never starts on a crosswalk', () => {
  const terrain = {
    x0: 0,
    z0: 0,
    cell: 5000,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  };
  const roads = [
    [
      'primary',
      [
        [0, 0],
        [1800, 0],
      ],
    ],
  ];
  const path = createTrafficPath({ terrain, roads }, 1);
  const first = path.cars[0]!;
  const viewer = { x: 0, z: 0 };
  path.place(0, 0, 1200);
  const rules = createRoadRules(roads, () => 0, {
    zebras: Array.from({ length: 14 }, (_, i) => [15 + i * 30, 0]),
    signals: [],
  });
  expect(rules.zebras.length).toBeGreaterThan(10);
  path.setRules(rules);
  for (let i = 0; i < 30; i++) path.populate(1 / 30, viewer);
  expect(first.x).toBeGreaterThan(VISIBLE_RADIUS_M);
  // Restoring the open road should make the spare car available again.
  path.setRules(null);
  for (let i = 0; i < 30; i++) path.populate(1 / 30, viewer);
  expect(first.x).toBeLessThan(VISIBLE_RADIUS_M);
});

test('the traffic pool recycles distant cars before they can back up a lane', () => {
  const { path, lead, following } = convoy();
  // One of the two belongs to the local population. The other has
  // reached the far boundary and is surplus to the current view.
  path.place(1, 0, 180);
  path.setLimit(1);

  path.populate(1 / 24, { x: 0, z: 0 });
  expect(lead.absent).toBe(true);
  expect(following.absent).toBe(false);
});
