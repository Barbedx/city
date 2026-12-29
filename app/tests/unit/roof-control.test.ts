// When the roof of the convertible may move: the speed limit, turning back halfway, the seat.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { createRoof, ROOF_LIMIT_KMH } from '../../src/app/roof';
import { placeOf } from '../../src/app/restart';
import { parseResume } from '../../src/app/resume';
import type { Session } from '../../src/app/session';
import { setCarRenderer, type CarBody, type CarRenderer } from '../../src/traffic/car-renderer';

const SLOW = ROOF_LIMIT_KMH - 1;
const FAST = ROOF_LIMIT_KMH + 40;
const FRAME_S = 1 / 60;
const GLOBALS = ['addEventListener', 'removeEventListener', 'HTMLElement'] as const;
const scope = globalThis as unknown as Record<string, unknown>;
let saved: (PropertyDescriptor | undefined)[];
let page: EventTarget;

beforeEach(() => {
  saved = GLOBALS.map(name => Object.getOwnPropertyDescriptor(scope, name));
  page = new EventTarget();
  scope.addEventListener = page.addEventListener.bind(page);
  scope.removeEventListener = page.removeEventListener.bind(page);
  scope.HTMLElement = class {};
});
afterEach(() => {
  GLOBALS.forEach((name, i) => {
    const old = saved[i];
    if (old) Object.defineProperty(scope, name, old);
    else delete scope[name];
  });
});

function drive(model = 'cabriolet') {
  const scene = {} as Scene;
  const mesh = { isDisposed: () => false } as Mesh;
  const body = { mesh } as CarBody;
  setCarRenderer(scene, { bodyOf: () => body } as unknown as CarRenderer);
  const said: string[] = [];
  /** What the button «Дах» showed, without repeats; null: hidden. */
  const button: (string | null)[] = [];
  let sounds = 0;
  const car = { model, mesh, key: 'fleet:2', paint: 0, source: 'runtime' };
  const at = { kmh: 0, busy: false, impact: null as string | null };
  const s = {
    scene,
    driveActive: true,
    drivenCar: car as typeof car | null,
    drive: {
      pose: () => ({ x: 1, z: 2, yaw: 0, speed: at.kmh / 3.6 }),
      chase: { snapshot: () => ({ view: 'close', orbit: 0, height: 0 }) },
    },
    impacts: { kind: () => at.impact },
    economy: { say: (text: string) => said.push(text) },
    audio: { play: () => sounds++ },
    touchControls: {
      visible: true,
      setRoof(action: string | null) {
        if (button.at(-1) !== action) button.push(action);
      },
    },
    keyboardOwned: () => at.busy,
    onDispose() {},
  };
  const roof = createRoof(s as unknown as Session);
  roof.update(0);
  return {
    s,
    car,
    at,
    /** What the next start of the page reads. */
    kept: () =>
      parseResume(
        JSON.stringify({ ...placeOf(s as unknown as Session), at: 1, reason: 'test' }),
        2,
      )!.car!,
    said,
    button,
    roof,
    sounds: () => sounds,
    open: () => body.roof ?? 0,
    wait(seconds: number) {
      for (let t = 0; t < seconds; t += FRAME_S) roof.update(FRAME_S);
    },
    key: (init: object = {}) =>
      page.dispatchEvent(
        Object.assign(new Event('keydown'), { code: 'KeyB', repeat: false }, init),
      ),
  };
}

test('opens and closes all the way, standing and just under the limit', () => {
  const t = drive();
  t.roof.toggle();
  t.wait(8);
  expect(t.open()).toBe(1);
  t.at.kmh = SLOW;
  t.roof.toggle();
  t.wait(8);
  expect(t.open()).toBe(0);
  expect(t.sounds()).toBe(2);
});

test('over the limit a roof at rest stays and the player is told, also in reverse', () => {
  const t = drive();
  for (const kmh of [FAST, -FAST]) {
    t.at.kmh = kmh;
    t.said.length = 0;
    t.roof.toggle();
    t.wait(1);
    expect(t.open()).toBe(0);
    expect(t.said).toEqual([`Дах рухається на швидкості до ${ROOF_LIMIT_KMH} км/год`]);
  }
  expect(t.sounds()).toBe(0);
});

test('a roof that started in time arrives at any speed', () => {
  const t = drive();
  t.roof.toggle();
  t.wait(1);
  t.at.kmh = FAST;
  t.wait(8);
  expect(t.open()).toBe(1);
});

test('under the limit it turns round halfway as often as asked', () => {
  const t = drive();
  t.roof.toggle();
  t.wait(3);
  const half = t.open();
  t.roof.toggle();
  t.wait(1);
  expect(t.open()).toBeLessThan(half);
  t.roof.toggle();
  t.wait(8);
  expect(t.open()).toBe(1);
});

for (const start of [0, 1] as const)
  test(`over the limit it turns back once and starts no new trip, from ${start}`, () => {
    const t = drive();
    if (start) {
      t.roof.toggle();
      t.wait(8);
    }
    t.roof.toggle();
    t.wait(3);
    t.at.kmh = FAST;
    t.said.length = 0;
    t.roof.toggle();
    t.wait(1);
    expect(t.said).toHaveLength(0);
    t.roof.toggle();
    expect(t.said).toHaveLength(1);
    t.wait(8);
    expect(t.open()).toBe(start);
    t.roof.toggle();
    t.wait(1);
    expect(t.said).toHaveLength(2);
    expect(t.open()).toBe(start);
  });

test('B works, but not held, with Ctrl, while typing in a panel or in a crash', () => {
  const t = drive();
  t.key({ repeat: true });
  t.key({ ctrlKey: true });
  t.at.busy = true;
  t.key();
  t.at.busy = false;
  t.at.impact = 'train';
  t.key();
  t.wait(1);
  expect(t.open()).toBe(0);
  t.at.impact = null;
  t.key();
  t.wait(8);
  expect(t.open()).toBe(1);
});

test('the button «Дах» comes and goes with the convertible; its roof arrives without the driver', () => {
  const t = drive();
  expect(t.button).toEqual(['roofClosed']);
  t.roof.toggle();
  t.wait(1);
  t.s.driveActive = false;
  t.s.drivenCar = null;
  t.wait(8);
  expect(t.button).toEqual(['roofClosed', 'roofOpening', null]);
  expect(t.open()).toBe(1);
  t.roof.toggle();
  t.wait(1);
  expect(t.open()).toBe(1);
});

test('the button follows the roof: B, turning back halfway, an open roof kept over a new start', () => {
  const t = drive();
  t.key();
  t.wait(3);
  t.roof.toggle();
  t.wait(8);
  t.roof.toggle();
  t.wait(8);
  const seen = [
    'roofClosed',
    'roofOpening',
    'roofClosing',
    'roofClosed',
    'roofOpening',
    'roofOpen',
  ];
  expect(t.button).toEqual(seen);

  const kept = drive();
  kept.roof.restore();
  kept.wait(1);
  expect(kept.button).toEqual(['roofClosed', 'roofOpen']);
});

test('other cars have neither the button nor a roof to move', () => {
  const t = drive('jetta');
  t.roof.toggle();
  t.wait(1);
  expect(t.button).toEqual([null]);
  expect(t.open()).toBe(0);
});

test('an open roof is open after the page starts again, and the button closes it', () => {
  const before = drive();
  expect(before.kept().roof).toBeUndefined();
  before.roof.toggle();
  before.wait(2);
  expect(before.kept().roof).toBeUndefined();
  before.wait(3);
  expect(before.kept().roof).toBe(1);
  before.wait(8);
  expect(before.kept().roof).toBe(1);

  const after = drive();
  after.roof.restore();
  expect(after.open()).toBe(1);
  after.roof.toggle();
  after.wait(8);
  expect(after.open()).toBe(0);
  expect(after.kept().roof).toBeUndefined();
});

test('a kept roof of another car, or a damaged record, opens nothing', () => {
  const jetta = drive('jetta');
  jetta.roof.restore();
  expect(jetta.open()).toBe(0);
  expect(jetta.kept().roof).toBeUndefined();
  const record = { ...placeOf(drive().s as unknown as Session), at: 1, reason: 'test' };
  const damaged = { ...record, car: { ...record.car, roof: 'open' } };
  expect(parseResume(JSON.stringify(damaged), 2)!.car!.roof).toBeUndefined();
});
