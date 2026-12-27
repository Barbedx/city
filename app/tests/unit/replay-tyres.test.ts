import { afterEach, beforeEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import type { Session } from '../../src/app/session';
import { createDriftEffects } from '../../src/drive/drift-effects';
import { carKind } from '../../src/replay/kind-car';
import type { Puppet, Stage } from '../../src/replay/kinds';

const STEP_S = 1 / 30;
const parked = { x: 0, y: 0, z: 0, yaw: 0, slide: 0, travel: 0, slip: 0 };
let engine: NullEngine;
let scene: Scene;
let puppet: Puppet;
let stage: Stage;
let session: Session;
beforeEach(async () => {
  engine = new NullEngine();
  scene = new Scene(engine);
  session = {
    scene,
    audio: { play: () => true },
    params: { time: 'day' },
    surfaceIndex: { heightAt: () => 0 },
    fleet: { createMesh: () => new Mesh('car', scene), setPose: () => {}, list: () => [] },
  } as unknown as Session;
  stage = await carKind.createStage(session);
  puppet = stage.puppet('sedan|0|', 'me/car')!;
});
afterEach(() => {
  puppet.dispose();
  stage.dispose();
  scene.dispose();
  engine.dispose();
});

const smoking = () => !!scene.getMeshByName('drift/smoke')?.isEnabled();
function slide() {
  for (let i = 0; i < 6; i++) {
    puppet.apply({ ...parked, z: 3 - i * 0.5, travel: 15, slide: 1, slip: 0.7 }, STEP_S);
    stage.frame!(STEP_S);
  }
  expect(smoking()).toBe(true);
}

for (const stopped of [true, false]) {
  test('replay smoke fades when the car ' + (stopped ? 'stops' : 'leaves the shot'), () => {
    slide();
    if (!stopped) puppet.dispose();
    for (let i = 0; i < 30; i++) {
      if (stopped) puppet.apply(parked, STEP_S);
      stage.frame!(STEP_S);
    }
    expect(smoking()).toBe(false);
  });
}

test('restarting a replay removes the skid and smoke without touching live traffic', () => {
  slide();
  expect(scene.getMeshByName('drift/marks')?.isEnabled()).toBe(true);
  stage.reset?.();
  puppet.apply(parked, STEP_S);
  stage.frame!(STEP_S);
  expect(smoking()).toBe(false);
  expect(scene.getMeshByName('drift/marks')?.isEnabled() ?? false).toBe(false);
});
test('a stopped car stays on its slope when the replay pauses', () => {
  const pose = { ...parked, pitch: 0.11, roll: -0.07 };
  puppet.apply(pose, 0);
  const mesh = scene.getMeshByName('car')!;
  expect(mesh.rotation.x).toBeCloseTo(-pose.pitch);
  expect(mesh.rotation.z).toBeCloseTo(pose.roll);
});

test('hide the live trails just for the duration of a replay', () => {
  const effects = createDriftEffects(scene, {
    audio: session.audio,
    roadAt: () => 0,
    puffs: 16,
    light: 1,
  });
  session.drift = effects;
  for (let i = 0; i < 6; i++)
    effects.update(STEP_S, { ...parked, z: i }, { travel: 13, slide: 1, slipAngle: 0.7, steer: 0 });
  expect(smoking()).toBe(true);
  const show = carKind.hideLive!(session);
  expect(smoking()).toBe(false);
  expect(scene.getMeshByName('drift/marks')!.isEnabled()).toBe(false);
  show();
  expect(smoking()).toBe(true);
  expect(scene.getMeshByName('drift/marks')!.isEnabled()).toBe(true);
  effects.dispose();
});
