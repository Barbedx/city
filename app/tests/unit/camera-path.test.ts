import { expect, test } from 'bun:test';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import type { NearbyCars } from '../../src/camera/traffic-view';
import { createChaseCamera } from '../../src/drive/chase-camera';
import { createCameraPath } from '../../src/drive/camera-path';
import type { TreeRow } from '../../src/destruction/tree-trunks';

const boomM = 4.65;
const frameS = 1 / 60;
function example(trees: TreeRow[], vehicles?: NearbyCars) {
  let lookups = 0;
  let fence = false;
  const path = createCameraPath(
    () => {
      lookups++;
      return trees;
    },
    (_x, _z, _reach, visit) => {
      if (fence)
        visit({
          kind: 'fence',
          minY: 0,
          maxY: 2.1,
          box: { cx: 3.7, cz: 0, ux: 0, uz: 1, vx: -1, vz: 0, hu: 3, hv: 0.1 },
        });
    },
    vehicles,
  );
  const position = new Vector3();
  const camera = {
    position,
    setTarget: () => {},
    getEngine: () => ({ getAspectRatio: () => 1.8 }),
    fov: 0.9,
  } as unknown as TargetCamera;
  const chase = createChaseCamera(() => 0, undefined, path);
  chase.restore({ view: 'orbit', orbit: Math.PI / 2, height: 1.55 });
  const step = (x = 0) => chase.apply(camera, frameS, x, 0, 0, 0, 0);
  return { position, step, path, lookups: () => lookups, fence: (on: boolean) => (fence = on) };
}

test('orbit clears a trunk even when it stands just behind the lens', () => {
  const rig = example([[4.69, 0, 0, 1.1, 2]]);
  rig.step();
  expect(rig.position.x).toBeLessThan(3.5);
  expect(rig.position.x).toBeGreaterThan(2.5);
  expect(rig.position.y).toBeCloseTo(1.55);
  const x = rig.position.x;
  rig.step(-6);
  expect(rig.position.x + 6).toBeGreaterThan(x);
  expect(rig.position.x + 6).toBeLessThan(x + 0.2);
});

test('trees beside, below and behind the car leave the view alone', () => {
  const rig = example([
    [3, 0, 3, 1, 1],
    [4, -17, 0, 1, 2],
    [-1, 0, 0, 1.5, 1],
  ]);
  for (let i = 0; i < 20; i++) rig.step();
  expect(rig.position.x).toBeCloseTo(boomM);
  expect(rig.position.y).toBeCloseTo(1.55);
  expect(rig.lookups()).toBe(1);
});

test('a standing fence checks the low camera only and releases it after a crash', () => {
  const rig = example([]);
  rig.fence(true);
  rig.step();
  expect(rig.position.x).toBeLessThan(3.5);
  expect(rig.path(0, 1, 0, 1, 0, boomM, 5)).toBe(boomM);
  rig.fence(false);
  for (let i = 0; i < 24; i++) rig.step();
  expect(rig.position.x).toBeCloseTo(boomM);
});

test('orbiting past a nearby tree closes the view gradually from either side', () => {
  const rig = example([[4.3, 0, 0, 1.2, 1]]);
  let last = boomM;
  for (let degree = 0; degree <= 180; degree += 2) {
    const a = (degree * Math.PI) / 180;
    const back = rig.path(0, 0.9, 0, Math.sin(a), Math.cos(a), boomM, 1.55);
    expect(Math.abs(back - last)).toBeLessThan(0.3);
    last = back;
  }
});

test('look over the roof if there is less room than the length of the car', () => {
  const rig = example([[2.4, 0, 0, 1.2, 1]]);
  rig.step();
  expect(rig.position.x).toBeLessThan(1.2);
  expect(rig.position.y).toBeGreaterThan(3);
});

test('the side of a bus blocks an orbit, but a vehicle under the bridge never does', () => {
  const centre = { x: 3.2, y: 1, z: 3, yaw: 0 };
  const path = createCameraPath(
    () => [],
    () => {},
    (_x, _z, _r, visit) =>
      visit({
        from: centre,
        to: centre,
        length: 10.5,
        width: 2.5,
        height: 3.05,
      }),
  );
  expect(path(0, 2, 0, 1, 0, boomM, 2)).toBeCloseTo(1.59);
  expect(path(0, 6, 0, 1, 0, boomM, 6)).toBe(boomM);
  centre.yaw = Math.PI / 2;
  expect(path(0, 2, 0, 1, 0, boomM, 2)).toBe(boomM);
  centre.z = -4;
  expect(path(0, 2, 0, 0, -1, boomM, 2)).toBeCloseTo(2.39);
});

test('the orbit moves in before the side of a passing bus would cut across the camera', () => {
  const centre = { x: 3, y: 0, z: 15, yaw: 0 };
  const bus = { from: { ...centre }, to: centre, length: 10.5, width: 2.5, height: 3.05 };
  const { position, step } = example([], (_x, _z, _radius, visit) => visit(bus));
  step();
  const previous = position.clone();
  let largest = 0;
  for (let frame = 0; frame < 180; frame++) {
    bus.from.z = centre.z;
    centre.z -= 11 * frameS;
    step();
    largest = Math.max(largest, Vector3.Distance(position, previous));
    if (Math.abs(centre.z) < bus.length / 2)
      expect(position.x).toBeLessThan(centre.x - bus.width / 2);
    previous.copyFrom(position);
  }
  expect(position.x).toBeCloseTo(boomM);
  expect(largest).toBeLessThan(0.6);
});
