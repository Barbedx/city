import { describe, expect, test } from 'bun:test';
import { LANE_OFFSET_M, NARROW_LANE_OFFSET_M } from '../../src/traffic/traffic-graph';
import { ROAD_LIFT_M } from '../../src/traffic/traffic-height';
import {
  TRAFFIC_CAR_COUNT,
  VISIBLE_RADIUS_M,
  createTrafficPath,
  type TrafficSurface,
} from '../../src/traffic/traffic-path';
import { readRoadRows, roadSampleAt } from '../../src/traffic/traffic-roads';
import { surfaceHeightAt, terrainHeightAt } from '../../src/traffic/traffic-terrain';

/** Flat 1 km cell grid; `n = 1` means every height query is the same. */
function terrain(): TrafficSurface['terrain'] {
  return {
    x0: 0,
    z0: 0,
    cell: 1000,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  };
}

function surface(roads: unknown, grid = terrain()): TrafficSurface {
  return { terrain: grid, roads };
}

/** One straight residential way along +x. */
function straight(length: number): unknown {
  return [
    [
      'residential',
      [
        [0, 0],
        [length, 0],
      ],
    ],
  ];
}

describe('traffic path', () => {
  test('outer region terrain and roads join the city surface', () => {
    const inner: TrafficSurface['terrain'] = {
      x0: -1000,
      z0: -1000,
      cell: 2000,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    };
    const region: TrafficSurface['terrain'] = {
      x0: -2000,
      z0: -2000,
      cell: 4000,
      n: 1,
      heights: [
        [50, 50],
        [50, 50],
      ],
    };
    expect(surfaceHeightAt(inner, region, 0, 0)).toBeCloseTo(0, 9);
    expect(surfaceHeightAt(inner, region, 1500, 0)).toBeCloseTo(50, 9);
    const path = createTrafficPath(
      {
        terrain: inner,
        regionTerrain: region,
        roads: straight(200),
        regionRoads: [
          [
            'primary',
            [
              [2000, 0],
              [2200, 0],
            ],
          ],
        ],
      },
      2,
    );
    expect(path.graph.edges).toHaveLength(2);
    expect(path.cars).toHaveLength(2);
    expect(path.graph.edges.map(edge => edge.kind)).toEqual(['residential', 'primary']);
  });

  test('terrain height is bilinear and clamps to the grid', () => {
    const grid: TrafficSurface['terrain'] = {
      x0: 0,
      z0: 0,
      cell: 100,
      n: 2,
      heights: [
        [0, 10, 100],
        [20, 30, 200],
        [40, 50, 300],
      ],
    };
    expect(terrainHeightAt(grid, 50, 50)).toBeCloseTo(15, 9);
    expect(terrainHeightAt(grid, -100, -100)).toBeCloseTo(0, 9);
    expect(terrainHeightAt(grid, 5000, 5000)).toBeCloseTo(300, 9);
  });

  test('reads only well-formed roads and drops duplicate points', () => {
    const roads = readRoadRows([
      [
        'residential',
        [
          [0, 0],
          [0, 0],
          [100, 0],
        ],
      ],
      [
        'residential',
        [
          [0, 0],
          [10, 0],
        ],
      ],
      [
        'residential',
        [
          [0, 0],
          [0, 0],
        ],
      ],
      [
        'residential',
        [
          [0, 0],
          [50, Number.NaN],
          [100, 0],
        ],
      ],
      [
        42,
        [
          [0, 0],
          [100, 0],
        ],
      ],
      ['residential', 'not points'],
      null,
    ]);
    expect(roads.map(road => road && Math.round(road.length))).toEqual([
      100,
      10,
      null,
      100,
      null,
      null,
      null,
    ]);
    expect(roads[0]!.points).toHaveLength(2);
  });

  test('road samples walk the polyline and clamp at both ends', () => {
    const road = readRoadRows([
      [
        'primary',
        [
          [0, 0],
          [100, 0],
          [100, 100],
        ],
      ],
    ])[0]!;
    expect(roadSampleAt(road, -10).x).toBeCloseTo(0, 9);
    expect(roadSampleAt(road, 40).x).toBeCloseTo(40, 9);
    expect(roadSampleAt(road, 40).fz).toBeCloseTo(0, 9);
    const corner = roadSampleAt(road, 150);
    expect(corner.x).toBeCloseTo(100, 9);
    expect(corner.z).toBeCloseTo(50, 9);
    expect(corner.fx).toBeCloseTo(0, 9);
    expect(corner.fz).toBeCloseTo(1, 9);
    expect(roadSampleAt(road, 9999).z).toBeCloseTo(100, 9);
  });

  test('cars drive in the right lane: +z on the way along +x', () => {
    const path = createTrafficPath(surface(straight(5000)));
    expect(path.cars).toHaveLength(TRAFFIC_CAR_COUNT);
    const directions = new Set<number>();
    for (const car of path.cars) {
      const alongX = Math.sign(-Math.sin(car.yaw));
      directions.add(alongX);
      expect(car.z).toBeCloseTo(alongX * NARROW_LANE_OFFSET_M, 9);
    }
    expect(directions).toEqual(new Set([1, -1]));
    const main = createTrafficPath(
      surface([
        [
          'primary',
          [
            [0, 0],
            [900, 0],
          ],
        ],
      ]),
      1,
    );
    expect(Math.abs(main.cars[0]!.z)).toBeCloseTo(LANE_OFFSET_M, 9);
  });

  test('a visible car advances by speed × dt along a straight road', () => {
    const path = createTrafficPath(surface(straight(1_000_000)), 1);
    path.place(0, 0, 500_000);
    const car = path.cars[0]!;
    const before = car.x;
    path.update(1, { x: car.x, z: car.z });
    expect(car.active).toBe(true);
    expect(car.x - before).toBeCloseTo(car.speed, 6);
    expect(car.y).toBeCloseTo(terrainHeightAt(terrain(), car.x, car.z) + ROAD_LIFT_M, 9);
  });

  test('a passenger can stop a moving car between junctions and release it after getting out', () => {
    const path = createTrafficPath(surface(straight(10000)), 1);
    path.place(0, 0, 5000);
    const car = path.cars[0]!;
    const speed = car.currentSpeed;
    car.stopForPassenger = true;
    path.update(1 / 60, car);
    expect(car.currentSpeed).toBeGreaterThan(0);
    expect(car.currentSpeed).toBeLessThan(speed);
    for (let i = 0; i < 500; i++) path.update(1 / 60, car);
    expect(car.currentSpeed).toBe(0);
    const stoppedAt = car.travel;
    path.update(0.1, car);
    expect(car.travel).toBe(stoppedAt);
    car.stopForPassenger = false;
    path.update(0.1, car);
    expect(car.travel).toBeGreaterThan(stoppedAt);
  });

  test('town speeds: 20–35 km/h in side streets, 40–60 on main ones, the same for every client', () => {
    const of = (kind: string) =>
      createTrafficPath(
        surface([
          [
            kind,
            [
              [0, 0],
              [9000, 0],
            ],
          ],
        ]),
      );
    const kmh = (kind: string) => of(kind).cars.map(car => car.speed * 3.6);
    for (const speed of kmh('residential')) {
      expect(speed).toBeGreaterThan(25);
      expect(speed).toBeLessThan(38);
    }
    for (const speed of kmh('primary')) {
      expect(speed).toBeGreaterThan(40);
      expect(speed).toBeLessThan(60);
    }
    const pose = ({ x, z, yaw, speed }: { x: number; z: number; yaw: number; speed: number }) => [
      x,
      z,
      yaw,
      speed,
    ];
    expect(of('primary').cars.map(pose)).toEqual(of('primary').cars.map(pose));
  });

  test('at the road end the car U-turns into the other lane instead of wrapping', () => {
    const path = createTrafficPath(surface(straight(100)), 1);
    path.place(0, 0, 90);
    const car = path.cars[0]!;
    for (let i = 0; i < 600; i++) path.update(1 / 60, { x: car.x, z: car.z });
    expect(-Math.sin(car.yaw)).toBeCloseTo(-1, 6);
    expect(car.x).toBeLessThan(100);
    expect(car.z).toBeCloseTo(-NARROW_LANE_OFFSET_M, 6);
  });

  test('cars beyond the visibility radius neither move nor draw', () => {
    const path = createTrafficPath(
      surface([
        [
          'residential',
          [
            [0, 0],
            [100_000, 0],
          ],
        ],
        [
          'residential',
          [
            [0, 100_000],
            [100_000, 100_000],
          ],
        ],
      ]),
    );
    path.place(0, 0, 50_000);
    path.place(1, 1, 50_000);
    const near = path.cars[0]!;
    const far = path.cars[1];
    expect(Math.hypot(far!.x - near.x, far!.z - near.z)).toBeGreaterThan(VISIBLE_RADIUS_M);
    const before = { x: far!.x, z: far!.z };
    path.update(1, { x: near.x, z: near.z });
    expect(near.active).toBe(true);
    expect(far!.active).toBe(false);
    expect(far!.x).toBe(before.x);
    expect(far!.z).toBe(before.z);
    // Driving closer wakes the car up without advancing it on the same frame.
    path.update(0, { x: before.x, z: before.z });
    expect(far!.active).toBe(true);
    expect(far!.x).toBe(before.x);
  });

  test('a package without roads produces no cars', () => {
    expect(createTrafficPath(surface([])).cars).toHaveLength(0);
    expect(createTrafficPath({ terrain: terrain() }).cars).toHaveLength(0);
    expect(
      createTrafficPath(
        surface([
          [
            'residential',
            [
              [0, 0],
              [1, 0],
            ],
          ],
        ]),
      ).cars,
    ).toHaveLength(0);
  });
});

test('a driver stops short of a live fence, then resumes when it breaks', () => {
  let standing = true;
  const path = createTrafficPath(surface(straight(10000)), 1, {
    fences: (_x, _z, _r, visit) => {
      if (standing) visit({ cx: 5020, cz: 0, ux: 0, uz: 1, vx: 1, vz: 0, hu: 5, hv: 0.07 });
    },
  });
  path.place(0, 0, 5000);
  const car = path.cars[0]!;
  for (let i = 0; i < 200; i++) path.update(1 / 30, car);
  expect(car.x).toBeGreaterThan(5010);
  expect(car.x + car.length / 2).toBeLessThan(5019.93);
  expect(car.currentSpeed).toBe(0);
  standing = false;
  for (let i = 0; i < 120; i++) path.update(1 / 30, car);
  expect(car.x).toBeGreaterThan(5020);
});
