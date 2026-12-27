import { expect, test } from 'bun:test';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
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
  expect(body.cockpit).toBe(true);
  chase.apply(camera, 0.01, 0, 0, 0, 0, 0);
  expect(position.x).toBeCloseTo(-CAR_CABINS.jetta!.x, 4);
  chase.cycle();
  expect(chase.view).toBe('close');
  expect(body.cockpit).toBe(false);
  chase.apply(camera, 0.01, 0, 0, 0, 0, 0);
  expect(position.z).toBeGreaterThan(5);
  chase.restore(saved);
  expect(body.cockpit).toBe(true);
  chase.leave();
  expect(body.cockpit).toBe(false);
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
