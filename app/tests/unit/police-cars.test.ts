import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createCarFleet } from '../../src/drive/car-fleet';
import { createCityCollision } from '../../src/drive/city-collision';
import type { DriveSurface } from '../../src/drive/drive';
import type { MovingBody } from '../../src/drive/impact-geometry';
import { createPoliceCars } from '../../src/police/police-cars';
import { detectKnockdown, type Knockable } from '../../src/render/pedestrian-impact';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import manifest from '../../public/assets/cars/manifest.json';

test('deployed patrols emit ordinary swept character contacts and clear their solids', () => {
  const engine = new NullEngine();
  try {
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
      nearbyCars() {},
      protectedPeople: () => [],
    });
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
