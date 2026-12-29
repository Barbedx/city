import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { expect, spyOn, test } from 'bun:test';
import { createPlayerCamera } from '../../src/camera/player-camera';
import * as figure from '../../src/render/avatars/player-figure';
import { clipCameraBy } from '../../src/site/indoor/view';
import { cameraMayBe, DEPTH_M, toLocal, toWorld, yawOf } from '../../src/site/police/plan';

const EYE_M = 1.5;
const BACK_M = 3;
const clip = clipCameraBy((x, y, z) => {
  const { u, v } = toLocal(x, z);
  return cameraMayBe(u, v, y);
});
/** The third-person camera of a player at (u, v) of the plan who looks along (du, dv). */
const cameraAt = (u: number, v: number, du: number, dv: number) => {
  const from = toWorld(u, v);
  const back = toWorld(u - du * BACK_M, v - dv * BACK_M);
  const eye = clip(new Vector3(from.x, EYE_M, from.z), new Vector3(back.x, EYE_M + 1, back.z));
  return { ...toLocal(eye.x, eye.z), y: eye.y };
};

test('the camera rests on the back wall of the cell while the player walks to and from it', () => {
  const wall = DEPTH_M - 0.15;
  for (let v = 7.7; v < 10.3; v += 0.02) {
    const eye = cameraAt(6, v, 0, -1);
    expect(eye.v).toBeLessThanOrEqual(wall);
    expect(eye.v).toBeGreaterThan(wall - 0.002);
  }
});

test('the camera slides along the side wall of the cell without jumps in a diagonal walk', () => {
  const side = Math.SQRT1_2;
  let last = cameraAt(5, 7.4, side, -side);
  for (let way = 0.02; way < 1.6; way += 0.02) {
    const eye = cameraAt(5 + way * side, 7.4 + way * side, side, -side);
    expect(Math.hypot(eye.u - last.u, eye.v - last.v)).toBeLessThan(0.05);
    last = eye;
  }
});

test('the camera keeps its full distance where no wall is behind the player', () => {
  const eye = cameraAt(7, 7.2, 0, -1);
  expect(eye.v).toBeCloseTo(10.2, 2);
  expect(eye.y).toBeCloseTo(EYE_M + 1, 6);
});

test('the own body is not drawn while the wall presses the camera into its head', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  let obscured = false;
  const create = figure.createPlayerFigure;
  const made = spyOn(figure, 'createPlayerFigure').mockImplementation((...args) => ({
    ...create(...args),
    setObscured: on => void (obscured = on),
  }));
  const cam = createPlayerCamera(scene);
  cam.setMode('third');
  cam.setClip(clip);
  const shownAt = (v: number): boolean => {
    const { x, z } = toWorld(6, v);
    const yaw = yawOf(0, -1);
    const state = { x, y: 0, z, yaw, pitch: 0, vy: 0, grounded: true, buttons: 0, lastSeq: 0 };
    cam.update(state, state, 1, 0, yaw);
    return !obscured;
  };
  try {
    expect(shownAt(9)).toBe(true);
    expect(shownAt(10.3)).toBe(false);
    expect(shownAt(9)).toBe(true);
    // Between the two limits, 0.58 m from the camera, the body stays as it was: no flicker.
    expect(shownAt(9.9)).toBe(true);
    expect(shownAt(10)).toBe(false);
    expect(shownAt(9.9)).toBe(false);
    expect(shownAt(9.7)).toBe(true);
    expect(shownAt(9.9)).toBe(true);
    // The eyes of the first person are always this near.
    cam.setMode('first');
    expect(shownAt(10.3)).toBe(true);
  } finally {
    made.mockRestore();
    cam.dispose();
    scene.dispose();
    engine.dispose();
  }
});
