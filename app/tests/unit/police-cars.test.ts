import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createCarFleet } from '../../src/drive/car-fleet';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import type { DriveSurface } from '../../src/drive/drive';
import type { MovingBody } from '../../src/drive/impact-geometry';
import { chaseCar, updateChaser } from '../../src/police/chase-driver';
import { createPoliceCars, type PoliceCarPorts } from '../../src/police/police-cars';
import { detectKnockdown, type Knockable } from '../../src/render/pedestrian-impact';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import manifest from '../../public/assets/cars/manifest.json';

function fixture(engine: NullEngine) {
  const scene = new Scene(engine);
  const fleet = createCarFleet(scene);
  const surface: DriveSurface = {
    spawn: { x: 0, z: 0, yaw: -Math.PI / 2 },
    terrain: {
      x0: -200,
      z0: -200,
      cell: 400,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    buildings: [],
    roads: [
      [
        'primary',
        [
          [-150, 0],
          [150, 0],
        ],
      ],
    ],
  };
  const collision = createCityCollision(surface);
  const models = parseCarManifest(manifest)!;
  const cars = createPoliceCars(scene, {
    models: () => models,
    fleet: () => fleet,
    surface: () => surface,
    collision: () => collision,
    ground: { heightAt: () => 0 },
    obstacles: () => null,
    physics: () => 'real',
    way: () => null,
    wet: () => false,
    heading: () => -Math.PI / 2,
    nearbyCars() {},
    protectedPeople: () => [],
  });
  return { cars, collision };
}

test('deployed patrols emit ordinary swept character contacts and clear their solids', () => {
  const engine = new NullEngine();
  try {
    const { cars, collision } = fixture(engine);
    const dt = 1 / 60;
    for (let x = 0; x <= 135; x += 3) cars.update(dt, { x, z: 0 }, true, 0, 4);
    const person = { x: 100, y: 0, z: 0 };
    const adult: Knockable = { knock: null, immuneS: 0 };
    const child: Knockable = { knock: null, immuneS: 0 };
    for (let frame = 0; frame < 250; frame++) {
      cars.update(dt, { x: 135, z: 0 }, true, 2, 4);
      const moving: MovingBody[] = [];
      cars.forEachMovingCar(body => moving.push(body));
      detectKnockdown(adult, person, person, 1.75, moving);
      detectKnockdown(child, person, person, 1.2, moving, true);
    }
    expect(cars.positions().map(car => car.spec.id)).toEqual(['police-duster', 'police-corolla']);
    expect(adult.knock?.dirX).toBeGreaterThan(0.9);
    expect(child.knock).toBeNull();
    const { x, z } = cars.positions()[0]!;
    expect(collision.isClear(x, z, 0.4)).toBe(false);
    cars.clear();
    expect(collision.isClear(x, z, 0.4)).toBe(true);
  } finally {
    engine.dispose();
  }
});

test('a patrol can respond before the player drives and on foot, parking short of the last sighting', () => {
  const engine = new NullEngine();
  try {
    const { cars, collision } = fixture(engine);
    const target = { x: 0, z: 0 };
    for (const driving of [false, true]) {
      cars.update(1 / 60, target, driving, 1, 2);
      expect(cars.positions()).toHaveLength(1);
      const start = cars.positions()[0]!;
      expect(start.x).toBeGreaterThan(45);
      expect(cars.sees(target)).toBe(true);
      expect(cars.sees({ x: -130, z: 0 })).toBe(false);
      collision.setSolid(987, boxFromPose(22, 0, 0, 6, 6));
      expect(cars.sees(target)).toBe(false);
      collision.removeSolid(987);
      for (let i = 0; i < 600; i++) cars.update(1 / 60, target, driving, 1, 2);
      const car = cars.positions()[0]!;
      expect(Math.hypot(car.x, car.z)).toBeGreaterThan(3.2);
      expect(Math.hypot(car.x, car.z)).toBeLessThan(6.1);
      expect(Math.abs(car.speed)).toBeLessThan(0.5);
      cars.clear();
    }
  } finally {
    engine.dispose();
  }
});

test('a patrol nose-on to a wall or a parked car gets out and round it', () => {
  // Yaw 0 looks to -z. The way leads round the car, whose side the patrol stands against.
  const round = [
    [4.5, -3],
    [4.5, -9],
    [0, -16],
  ] as const;
  const across = { yaw: Math.PI / 2, goal: { x: 0, z: -45 }, way: round, within: 30 };
  const jams = [
    { ...across, box: [0, -3.6, 4.5, 1.8] },
    { ...across, box: [0.5, -3.5, 4.5, 1.8] },
    { yaw: Math.PI / 2, goal: { x: 0, z: 40 }, way: [], within: 11, box: [0, -3.2, 30, 0.6] },
  ] as const;
  const specs = parseCarManifest(manifest)!.filter(spec => spec.id.startsWith('police-'));
  expect(specs.length).toBeGreaterThan(1);
  for (const spec of specs)
    for (const { box, yaw, goal, way, within } of jams) {
      const engine = new NullEngine();
      try {
        const surface: DriveSurface = {
          spawn: { x: 0, z: 0, yaw: 0 },
          terrain: {
            x0: -200,
            z0: -200,
            cell: 400,
            n: 1,
            heights: [
              [0, 0],
              [0, 0],
            ],
          },
          buildings: [],
          roads: [],
        };
        const collision = createCityCollision(surface);
        const [x, z, length, width] = box;
        collision.setSolid(900, boxFromPose(x, z, yaw, length / 2, width / 2));
        const ports: PoliceCarPorts = {
          models: () => [],
          fleet: () => null,
          surface: () => surface,
          collision: () => collision,
          ground: { heightAt: () => 0 },
          obstacles: () => null,
          physics: () => 'real',
          way: (from, to) => [
            { x: from.x, z: from.z },
            ...way.filter(([, z]) => z < from.z - 0.5).map(([x, z]) => ({ x, z })),
            { x: to.x, z: to.z },
          ],
          wet: () => false,
          heading: () => 0,
          nearbyCars() {},
          protectedPeople: () => [],
        };
        const start = { x: 0, z: 0, yaw: 0, speed: 0, s: 0 };
        const car = chaseCar(
          new Scene(engine),
          ports,
          surface,
          collision,
          start,
          spec,
          1,
          undefined,
        );
        let t = 0;
        while (t < within && Math.hypot(car.x - goal.x, car.z - goal.z) > 8) {
          updateChaser(car, ports, 1 / 60, t, goal, null, 14);
          t += 1 / 60;
        }
        expect(t).toBeLessThan(within);
      } finally {
        engine.dispose();
      }
    }
});
