import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createDriveMode, type DriveSurface } from '../../src/drive/drive';
import { BAY, garageAt, GARAGES } from '../../src/drive/garages';
import { createHoleRide } from '../../src/drive/hole-ride';
import { DEEPEST_HOLE_M, type RoadHoles } from '../../src/drive/potholes';
import { FELT_BELOW, missing, slackOf, weave, wornBy } from '../../src/drive/suspension';
import { createSuspensionStore, SUSPENSION_STORAGE_KEY } from '../../src/drive/suspension-store';
import type { MarkKind } from '../../src/ui/compass';
import { focusDirections } from '../../src/ui/compass-focus';

const engines: NullEngine[] = [];
afterEach(() => {
  while (engines.length) engines.pop()!.dispose();
});

const surface: DriveSurface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: -1000, z0: -1000, cell: 2000, n: 1, heights: [[0, 0], [0, 0]] },
  buildings: [],
}; // prettier-ignore

/** Drives north over a hole under the left wheels. */
function pass(slack: number, speed = 12, steer = 0) {
  const engine = new NullEngine();
  engines.push(engine);
  const hole = { x: -0.75, z: -200, radius: 0.5, depth: DEEPEST_HOLE_M };
  const holes: RoadHoles = {
    inCell: () => hole,
    depthAt: (x, z) => (Math.hypot(x - hole.x, z - hole.z) <= hole.radius ? hole.depth : 0),
  };
  const blows: number[] = [];
  const car = createDriveMode(new Scene(engine), surface, undefined, undefined, null, {
    hud: false,
    holes,
    onHole: blow => blows.push(blow),
  });
  car.place(0, 0, 0);
  car.setActive(true);
  car.setSlack(slack);
  let aside = 0;
  for (let i = 0; i < 6000 && car.pose().z > -260; i++) {
    car.update(1 / 60, car.motion().travel < speed ? 1 : 0, steer, false);
    if (car.pose().z > -190) aside = Math.max(aside, Math.abs(car.pose().x));
  }
  return { blows, aside, end: car.pose() };
}

describe('wear of the suspension', () => {
  test('grows with the speed and the depth and never goes below nothing', () => {
    expect(wornBy(1, 0)).toBe(1);
    expect(1 - wornBy(1, 1)).toBeCloseTo((1 - wornBy(1, 0.5)) * 4, 9);
    expect(wornBy(0.001, 1)).toBe(0);
    const [slow] = pass(0, 5).blows;
    const [fast] = pass(0, 16).blows;
    expect(wornBy(1, fast!)).toBeLessThan(wornBy(1, slow!));
  });

  test('is not felt at first and then more and more', () => {
    expect(slackOf(1)).toBe(0);
    expect(slackOf(FELT_BELOW)).toBe(0);
    expect(slackOf(FELT_BELOW / 2)).toBeCloseTo(0.5, 9);
    expect(slackOf(0)).toBe(1);
  });
});

describe('a worn car', () => {
  test('a sound one drives exactly as before', () => {
    const { aside, end } = pass(0);
    expect(aside).toBe(0);
    expect(end.yaw).toBe(0);
  });

  test('weaves within its lane and keeps its speed', () => {
    const sound = pass(0);
    const worn = pass(1);
    expect(worn.aside).toBeGreaterThan(0.1);
    expect(worn.aside).toBeLessThan(1.5);
    expect(worn.end.speed).toBeGreaterThan(sound.end.speed * 0.95);
  });

  test('sways after a hole and settles again', () => {
    const swing = (slack: number, seconds: number) => {
      const ride = createHoleRide({
        inCell: () => null,
        depthAt: (x, z) => (x < 0 && z > 0 ? DEEPEST_HOLE_M : 0),
      });
      ride.slack = slack;
      ride.step(0, 0, 0, 2.6, 20);
      let sway = 0;
      for (let t = 0; t < seconds; t += 1 / 120) {
        ride.settle(1 / 120);
        sway = Math.max(sway, Math.abs(ride.sway));
      }
      return { sway, left: Math.hypot(ride.sway, ride.lift) };
    };
    expect(swing(0, 1).sway).toBe(0);
    expect(swing(1, 1).sway).toBeGreaterThan(0.02);
    expect(swing(1, 1).sway).toBeLessThan(0.08);
    expect(swing(1, 1).left).toBeGreaterThan(swing(0, 1).left);
    expect(swing(1, 6).left).toBeLessThan(0.002);
  });

  test('the weave leads to both sides alike and is gone when the car stands', () => {
    const all = Array.from({ length: 5500 }, (_, i) => weave(1, i / 100, 20));
    expect(all.reduce((sum, turn) => sum + turn, 0)).toBeCloseTo(0, 6);
    expect(Math.max(...all)).toBeLessThan(0.1);
    expect(weave(1, 14, 0)).toBe(0);
    expect(weave(0, 14, 20)).toBe(0);
  });
});

describe('the garages', () => {
  test('a car in the bay is found whichever way it stands', () => {
    for (const garage of GARAGES) {
      const fx = -Math.sin(garage.yaw);
      const fz = -Math.cos(garage.yaw);
      const along = (m: number) => garageAt(garage.x + fx * m, garage.z + fz * m);
      const across = (m: number) => garageAt(garage.x + fz * m, garage.z - fx * m);
      expect(along(BAY.length / 2 - 0.1)).toBe(garage);
      expect(along(BAY.length / 2 + 0.1)).toBeNull();
      expect(across(BAY.width / 2 - 0.1)).toBe(garage);
      expect(across(BAY.width / 2 + 0.1)).toBeNull();
    }
  });

  test('the price is what is missing, in whole hundredths', () => {
    expect(missing(1)).toBe(0);
    expect(missing(0.995)).toBe(1);
    expect(missing(0.4)).toBe(60);
    expect(missing(0)).toBe(100);
  });
});

describe('what is kept', () => {
  const memory = (text?: string) => {
    const kept = new Map(text === undefined ? [] : [[SUSPENSION_STORAGE_KEY, text]]);
    return {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
  };

  test('every car has its own health, also after a reload', () => {
    const storage = memory();
    const store = createSuspensionStore(storage);
    store.set('start', 0.4);
    store.set('parked:1,2', 0.7);
    store.save();
    const again = createSuspensionStore(storage);
    expect([again.get('start'), again.get('parked:1,2'), again.get('other')]).toEqual([
      0.4, 0.7, 1,
    ]);
    again.set('start', 1);
    again.save();
    expect(storage.getItem(SUSPENSION_STORAGE_KEY)).toBe('{"parked:1,2":0.7}');
  });

  test('damaged records and a forbidden storage leave whole cars', () => {
    for (const text of ['{', 'null', '[]', '{"start":"x"}', '{"start":-1}', '{"start":7}'])
      expect(createSuspensionStore(memory(text)).get('start')).toBe(1);
    expect(createSuspensionStore(null).get('start')).toBe(1);
  });

  test('the cars not touched for the longest time are forgotten', () => {
    const store = createSuspensionStore(null);
    for (let i = 0; i <= 200; i++) store.set(`car${i}`, 0.5);
    expect([store.get('car0'), store.get('car1'), store.get('car200')]).toEqual([1, 0.5, 0.5]);
  });
});

test('a far garage is pointed at before the stops, but after food for a hungry player', () => {
  const at = { x: 0, z: 0 };
  const place = (kind: MarkKind, x: number) => ({ kind, x, z: 0 });
  const places = [place('garage', 1500), place('food', 40), place('quest', 90)];
  const kinds = (hungry: boolean) => focusDirections(places, at, false, hungry).map(p => p.kind);
  expect(kinds(false)).toEqual(['garage']);
  expect(kinds(true)).toEqual(['food']);
});
