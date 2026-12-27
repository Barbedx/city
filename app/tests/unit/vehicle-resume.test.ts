import { expect, test } from 'bun:test';
import { parseResume, startsDriving } from '../../src/app/resume';
import { carAtStart, restoreParkingSpace } from '../../src/app/car-start';
import { placeOf } from '../../src/app/restart';
import type { Session } from '../../src/app/session';
import { createChaseCamera } from '../../src/drive/chase-camera';

const now = 1000;
const car = { model: 'samara', paint: 1, key: 'traffic:3:samara:1', source: 'traffic' } as const;
const location = { at: now, kind: 'car', x: 10, z: 30, yaw: 1.2 };
const decode = (fields: object) => parseResume(JSON.stringify({ ...location, ...fields }), now);

test('a change in quality preserves the car, the adjusted orbit and police heat', () => {
  const chase = createChaseCamera(() => 0);
  chase.cycle();
  chase.look(110, 32);
  const position = placeOf({
    driveActive: true,
    drive: { pose: () => location, chase },
    drivenCar: { ...car, mesh: {}, kind: 'hatchback' },
    law: { state: () => ({ heat: 18 }) },
  } as unknown as Session);
  const next = decode({ ...position, quality: 'low' });
  expect(next?.car).toMatchObject(car);
  expect(next?.heat).toBe(18);
  expect(next?.car).not.toHaveProperty('mesh');
  const again = createChaseCamera(() => 0);
  again.restore(next!.car!.camera);
  expect(again.snapshot()).toEqual(chase.snapshot());
});

test('resume takes precedence over the original URL in both directions', () => {
  expect(startsDriving(decode({}), false)).toBe(true);
  expect(startsDriving(decode({ kind: 'foot' }), true)).toBe(false);
  expect(startsDriving(decode({ kind: 'air' }), true)).toBe(false);
  expect(startsDriving(null, true)).toBe(true);
  expect(startsDriving(null, false)).toBe(false);
});

test('bad optional car data never spoils a valid location', () => {
  const camera = { view: 'orbit', orbit: 0.2, height: 2 } as const;
  const valid = { ...car, camera };
  expect(decode({ car: valid })?.car).toEqual(valid);
  expect(decode({ kind: 'foot', car: valid })?.car).toBeUndefined();
  for (const entry of [
    { paint: -1 },
    { paint: 12345 },
    { model: {} },
    { key: null },
    { source: 'unknown' },
    { camera: { view: 'speed' } },
    { paint: 2.5 },
  ]) {
    const next = decode({ car: { ...valid, ...entry }, heat: -1 });
    expect(next?.x).toBe(10);
    expect(next?.car).toBeUndefined();
    expect(next?.heat).toBeUndefined();
  }
});

test('the pickup is independent of the catalogue and missing cars use the spare sedan', () => {
  const vehicle = { ...car, camera: { view: 'wide', orbit: 0, height: 2 } };
  const s = { resume: decode({ car: vehicle }) } as Session;
  expect(carAtStart(s, null)).toMatchObject({ kind: 'sedan', source: 'free' });
  s.resume = decode({ car: { ...vehicle, model: 'hero/cybertruck', paint: 0 } });
  expect(carAtStart(s, null)).toMatchObject({ kind: 'van', model: 'hero/cybertruck' });
});

test('vacate only the matched parked model, never a neighbour or an untrusted key', () => {
  const taken: number[] = [],
    hidden: number[] = [];
  const s = {
    collision: {
      nearestParkedCar: () => ({ index: 21, x: 27.2, z: -1.86 }),
      takeParked: (index: number) => taken.push(index),
    },
    parkedCars: { markTaken: (index: number) => hidden.push(index) },
  } as unknown as Session;
  restoreParkingSpace(s, 'parked:NaN,0');
  restoreParkingSpace(s, 'parked:26,-2');
  restoreParkingSpace(s, 'traffic:8:samara:1');
  expect(taken).toEqual([]);
  restoreParkingSpace(s, 'parked:27,-2');
  expect(taken).toEqual([21]);
  expect(hidden).toEqual([21]);
});

test('the parked GAZelle remains drivable even though traffic uses it as a bus', () => {
  const s = {
    resume: decode({
      car: {
        ...car,
        source: 'parked',
        key: 'parked:13,2',
        model: 'gazelle',
        camera: { view: 'wide', orbit: 0, height: 2 },
      },
    }),
  } as Session;
  const library = {
    spec: (id: string) => (id === 'gazelle' ? { kind: 'van', role: 'bus' } : null),
  } as unknown as Parameters<typeof carAtStart>[1];
  expect(carAtStart(s, library)).toMatchObject({ kind: 'van', model: 'gazelle' });
});
