import { afterEach, beforeEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { updateDriftEffects } from '../../src/app/driving';
import type { Session } from '../../src/app/session';
import { weatherNow } from '../../src/weather/state';
import { seasonNow } from '../../src/season/state';
import { createDriftEffects, type DriftEffects } from '../../src/drive/drift-effects';

const FRAME_S = 1 / 60;
let engine: NullEngine;
let scene: Scene;
let squeals: number;
let drift: DriftEffects;
/** The parts of a session the tyre effects read: the car keeps its last motion when stopped. */
let session: { driveActive: boolean; impact: string | null };
let run: (seconds: number) => void;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
  squeals = 0;
  session = { driveActive: true, impact: null };
  drift = createDriftEffects(scene, {
    audio: {
      play: () => {
        squeals++;
        return true;
      },
    },
    roadAt: () => 0,
    puffs: 24,
    light: 1,
  });
  let x = 0;
  const s = {
    get driveActive() {
      return session.driveActive;
    },
    impacts: { kind: () => session.impact },
    drive: {
      pose: () => ({ x, y: 0, z: 0, yaw: 0 }),
      motion: () => ({ travel: 15, slipAngle: 0.7, slide: 1, steer: -1 }),
    },
    drift,
  } as unknown as Session;
  run = seconds => {
    for (let t = 0; t < seconds; t += FRAME_S) {
      if (session.driveActive && !session.impact) x += 15 * FRAME_S;
      updateDriftEffects(s, FRAME_S);
    }
  };
});
afterEach(() => {
  weatherNow.wet = 0;
  seasonNow.winter = false;
  drift.dispose();
  scene.dispose();
  engine.dispose();
});

const smoking = (): boolean => scene.getMeshByName('drift/smoke')!.isEnabled();

test('a drift smokes, squeals and leaves marks', () => {
  run(1);
  expect(smoking()).toBe(true);
  expect(squeals).toBeGreaterThan(3);
  expect(scene.getMeshByName('drift/marks')!.isEnabled()).toBe(true);
});

for (const [what, stop] of [
  ['a train hits the car', () => (session.impact = 'train')],
  ['the player gets out', () => (session.driveActive = false)],
] as const)
  test(`${what} in a drift: silence at once, the smoke fades`, () => {
    run(1);
    const before = squeals;
    stop();
    run(1);
    expect(squeals).toBe(before);
    expect(smoking()).toBe(false);
  });

const sliding = { travel: 13, slipAngle: 0.7, slide: 1, steer: 0 };
const straight = { ...sliding, slipAngle: 0, slide: 0 };

function puffsByTyre() {
  const mesh = scene.getMeshByName('drift/smoke')!;
  const positions = mesh.getVerticesData('position')!;
  const colors = mesh.getVerticesData('color')!;
  let right = 0;
  let left = 0;
  for (let i = 0; i < positions.length / 3; i++) {
    if (colors[i * 4 + 3]! <= 0) continue;
    if (positions[i * 3]! > 0) right++;
    else left++;
  }
  return { left, right };
}

for (const hz of [12, 24, 60, 120]) {
  test(`both rear tyres smoke evenly within one shared budget at ${hz} Hz`, () => {
    for (let i = 0; i < hz; i++)
      drift.update(1 / hz, { x: 0, y: 0, z: (-13 * i) / hz, yaw: 0 }, sliding);
    const { left, right } = puffsByTyre();
    expect(left).toBeGreaterThan(7);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    expect(left + right).toBeLessThanOrEqual(21);
  });
}

test('tyre marks start on the vehicle axle and stay up on a bridge', () => {
  drift.fit({ x: 0.9, z: 1.5, width: 0.3 });
  for (const z of [0, -1]) drift.update(FRAME_S, { x: 0, y: 5, z, yaw: 0 }, sliding);
  const pos = scene.getMeshByName('drift/marks')!.getVerticesData('position')!;
  expect((pos[0]! + pos[3]!) / 2).toBeCloseTo(-0.9);
  expect(Math.abs(pos[0]! - pos[3]!)).toBeCloseTo(0.3);
  expect(pos[1]!).toBeGreaterThan(5);
  expect(pos[2]!).toBeCloseTo(1.5);
  drift.fit({ x: 0.7, z: 1.2, width: 0.2 });
  drift.update(FRAME_S, { x: 0, y: 5, z: -2, yaw: 0 }, sliding);
  expect(scene.getMeshByName('drift/marks')!.getVerticesData('color')![19]).toBe(0);
});

test('the tyres release the road in the air or on water', () => {
  for (let i = 0; i < 60; i++)
    drift.update(FRAME_S, { x: 0, y: 5, z: -i, yaw: 0 }, { ...sliding, grounded: false });
  expect(smoking()).toBe(false);
  expect(squeals).toBe(0);
  expect(scene.getMeshByName('drift/marks')!.isEnabled()).toBe(false);
});

for (const winter of [false, true]) {
  test(winter ? 'snow dust and compressed tracks' : 'water spray without dry rubber', () => {
    seasonNow.winter = winter;
    weatherNow.wet = winter ? 0 : 1;
    for (let i = 0; i < 60; i++)
      drift.update(FRAME_S, { x: 0, y: 0, z: (-13 * i) / 60, yaw: 0 }, straight);
    const { left, right } = puffsByTyre();
    expect(Math.min(left, right)).toBeGreaterThan(0);
    expect(squeals).toBe(0);
    expect(scene.getMeshByName('drift/marks')!.isEnabled()).toBe(winter);
    for (let i = 0; i < 60; i++)
      drift.update(FRAME_S, { x: 0, y: 0, z: -13, yaw: 0 }, { ...straight, travel: 0 });
    expect(smoking()).toBe(false);
  });
}
