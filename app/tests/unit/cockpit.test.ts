import { expect, test } from 'bun:test';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createCarBodies } from '../../src/drive/car-bodies';
import { setCarRenderer } from '../../src/traffic/car-renderer';
import { createCarLists } from '../../src/render/cars/car-lists';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { createChaseCamera } from '../../src/drive/chase-camera';
import { createCockpit } from '../../src/drive/cockpit';
import { driverSeat, routeBusModel } from '../../src/bus/seats';
import { CAR_CABINS } from '../../src/traffic/car-cabin';
import type { CarBody } from '../../src/traffic/car-renderer';
import { DEFAULT_LOOK } from '../../src/render/avatars/player-look';
import { outfitOf } from '../../src/render/avatars/player-outfit';
import { POLICE_PARTS } from '../../src/render/avatars/police-wardrobe';

function fixture() {
  const at = Matrix.Identity();
  const mesh = { computeWorldMatrix: () => at } as Mesh;
  const position = new Vector3();
  const aim = new Vector3();
  const camera = {
    position,
    fov: 0.8,
    setTarget: (v: Vector3) => aim.copyFrom(v),
    getEngine: () => ({ getAspectRatio: () => 1.7 }),
  } as unknown as TargetCamera;
  const body = { model: 'jetta', lean: new Float32Array(4) } as CarBody;
  return { mesh, camera, at, position, aim, body };
}

test('the fourth view is fitted per car and gives the body back on exit or a camera change', () => {
  const { camera, mesh, body, position } = fixture();
  const chase = createChaseCamera(() => 0);
  const size = { length: 4, height: 1.41 };
  chase.fit(size, createCockpit(mesh, body.model, body));
  for (const view of ['orbit', 'wide', 'cockpit'] as const) {
    chase.cycle();
    expect(chase.view).toBe(view);
  }
  const saved = chase.snapshot();
  expect(body.cockpit).toBeDefined();
  chase.apply(camera, 0.01, 0, 0, 0, 0, 0);
  expect(position.x).toBeCloseTo(-CAR_CABINS.jetta!.x, 4);
  chase.apply(camera, 0.01, 0, 0, 0, 0, 0, -4, -1);
  expect(body.cockpit).toEqual({ speed: -4, throttle: -1 });
  chase.cycle();
  expect(chase.view).toBe('close');
  expect(body.cockpit).toBeUndefined();
  chase.apply(camera, 0.01, 0, 0, 0, 0, 0);
  expect(position.z).toBeGreaterThan(5);
  chase.restore(saved);
  expect(body.cockpit).toBeDefined();
  chase.leave();
  expect(body.cockpit).toBeUndefined();
  chase.fit(size, createCockpit(mesh, 'unknown'));
  expect(chase.view).toBe('close');
  chase.restore(saved);
  expect(chase.view).toBe('close');
});

test('the eye follows the driver seat and suspension on all bodies, also away from the origin', () => {
  const { camera, mesh, body, position, at, aim } = fixture();
  Matrix.RotationYToRef(Math.PI / 2, at);
  at.setTranslationFromFloats(536, 12, -248);
  body.lean[2] = 0.04;
  for (const [model, seat] of Object.entries(CAR_CABINS)) {
    const view = createCockpit(mesh, model, { ...body, model })!;
    view.apply(camera, 1 / 60);
    expect(position.x).toBeCloseTo(536 + seat.z, 4);
    expect(position.y).toBeCloseTo(12 + seat.eye + 0.04, 4);
    expect(position.z).toBeCloseTo(-248 + seat.x, 4);
    expect(aim.x - position.x).toBeLessThan(-0.9);
  }
  for (const kind of ['city', 'intercity'] as const) {
    const view = createCockpit(mesh, routeBusModel(kind))!;
    view.apply(camera, 1 / 60);
    const seat = driverSeat(kind);
    expect(position.x).toBeCloseTo(536 + seat.z, 4);
    expect(position.y).toBeCloseTo(12 + seat.y + 0.6, 4);
    expect(position.z).toBeCloseTo(-248 - seat.x, 4);
  }
});

test('look to either side and down without moving the seat, then return to the road', () => {
  const { camera, mesh, body, position, aim } = fixture();
  const view = createCockpit(mesh, body.model, body)!;
  view.apply(camera, 0);
  const origin = position.clone();
  const road = aim.clone();
  view.look(180, 80);
  view.apply(camera, 0.2);
  expect(aim.x).toBeGreaterThan(road.x + 0.4);
  expect(aim.y).toBeLessThan(road.y);
  view.look(-2000, -1000);
  view.apply(camera, 0.2);
  expect(aim.x).toBeLessThan(road.x - 0.4);
  expect(aim.y).toBeGreaterThan(road.y);
  expect(position.equals(origin)).toBe(true);
  for (let i = 0; i < 180; i++) view.apply(camera, 1 / 60);
  expect(Vector3.Distance(aim, road)).toBeLessThan(0.001);
});

test('headwear and props clear the eye without changing the saved outfit or hiding the hands', () => {
  const look = {
    ...DEFAULT_LOOK,
    body: 'man',
    hat: 'combat_helmet',
    mask: 'domino',
    back: 'cape',
  } as typeof DEFAULT_LOOK;
  for (const service of [null, 'police'] as const) {
    const outside = outfitOf(look, service).parts;
    const inside = outfitOf(look, service, true).parts;
    expect(outside).toContain('head');
    expect(inside).toContain('hands');
    expect(inside).not.toContain('head');
    expect(inside).not.toContain(POLICE_PARTS.hat);
    expect(inside).not.toContain(look.hat);
    expect(inside.every(part => outside.includes(part))).toBe(true);
    expect(outfitOf(look, service).parts).toEqual(outside);
  }
});

test('steering and camera read this frame even if the car was drawn in the last render pass', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    const mesh = new Mesh('driver', scene);
    const cars = createCarLists(),
      bodies = createCarBodies(scene);
    setCarRenderer(scene, cars);
    bodies.adopt(
      mesh,
      {
        kind: 'sedan',
        length: 4.667,
        height: 1.45,
        width: 1.82,
        wheelRadius: 0.31,
        wheelbase: 2.65,
      },
      0,
      'jetta',
    );
    const body = cars.bodyOf!(mesh)!;
    const { camera } = fixture();
    const view = createCockpit(mesh, body.model, body)!;
    view.select(true);
    for (const z of [1, 0.81, 0.62, 0.75]) {
      mesh.computeWorldMatrix(true);
      bodies.setPose(mesh, 0, 0, z, 0, 0, 1 / 60);
      view.apply(camera, 1 / 60);
      expect(mesh.getWorldMatrix().m[14]).toBeCloseTo(z, 5);
      let count = 0;
      cars.forEachDriver!(camera.position, (_id, frame, cab) => {
        const eye = Vector3.TransformCoordinates(new Vector3(-cab.x, cab.eye, cab.z), frame);
        expect(Vector3.Distance(camera.position, eye)).toBeLessThan(0.0001);
        count++;
      });
      expect(count).toBe(1);
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('a sideways glance cannot turn through the shoulder into the seat', () => {
  for (const sign of [-1, 1]) {
    const { camera, mesh, body, position, aim } = fixture();
    const view = createCockpit(mesh, body.model, body)!;
    view.look(sign * 2000, 2000);
    view.apply(camera, 1 / 60);
    expect(aim.z).toBeLessThan(position.z);
    expect(Math.abs(aim.x - position.x)).toBeGreaterThan(0.9);
    expect(position.y - aim.y).toBeLessThan(0.34);
  }
});

test('Low keeps only the inspected driver, without switching to first person', () => {
  const { mesh, body } = fixture();
  const cars = createCarLists(true);
  const car = {
    ...body,
    lights: true,
    mesh: { ...mesh, uniqueId: 42, isEnabled: () => true },
    look: new Float32Array(4),
  } as CarBody;
  cars.addBody(car);
  const chase = createChaseCamera(() => 0);
  chase.fit({ length: 4, height: 1.4 }, createCockpit(car.mesh, car.model, car));
  const drivers = () => {
    let count = 0;
    cars.forEachDriver!(new Vector3(-4, 1.5, -2), () => count++);
    return count;
  };
  expect(drivers()).toBe(0);
  chase.setView('cockpit');
  chase.setView('orbit');
  expect(car.cockpit).toBeUndefined();
  expect(drivers()).toBe(1);
  chase.leave();
  expect(drivers()).toBe(0);
});
