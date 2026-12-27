import { expect, test } from 'bun:test';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { createChaseCamera } from '../../src/drive/chase-camera';
import { createCameraPath } from '../../src/drive/camera-path';
import type { TreeRow } from '../../src/destruction/tree-trunks';

const boomM = 4.65;
const frameS = 1 / 60;
function example(trees: TreeRow[]) {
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
