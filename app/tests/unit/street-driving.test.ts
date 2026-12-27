import { expect, test } from 'bun:test';
import { createAudioEngine } from '../../src/audio/engine';
import { createMotorSound, engineHz, playBump } from '../../src/audio/street';
import { createBumpRide, crossingTables, RISE_M } from '../../src/drive/speed-bumps';
import { roadClear } from '../../src/render/pedestrian-crossing';
import type { Gate } from '../../src/traffic/road-rules';

const gate: Gate = { kind: 'zebra', x: 0, z: 0, hx: 0, hz: -1, half: 3.5, signal: null };

test('a bus must clear the zebra with its tail before a pedestrian steps onto it', () => {
  const pose = (z: number) => ({ x: 1, y: 0, z, yaw: 0 });
  const clear = (before: number, after: number) =>
    roadClear(
      gate,
      [
        {
          from: pose(before),
          to: pose(after),
          width: 2.4,
          length: 9,
          height: 3,
        },
      ],
      0.1,
    );
  expect(clear(0, 0)).toBe(false);
  expect(clear(-4, -5)).toBe(false);
  expect(clear(-7, -8)).toBe(true);
  expect(clear(11, 10)).toBe(false);
  expect(clear(8, 8)).toBe(true);
});

test('raised crossings skip lights, main roads and existing bumps and follow the rendered tile', () => {
  const tables = crossingTables(
    [gate, { ...gate, signal: { axis: 0, offsetS: 0 } }, { ...gate, half: 9 }, { ...gate, x: 100 }],
    [[102, 0, 1, 3, 0]],
  );
  expect(tables).toHaveLength(1);
  const ride = createBumpRide([], tables);
  const step = (z: number) => ride.step(0, z, 0, 2.6, null);
  expect(step(3).contact).toBe(false);
  tables[0]!.active = true;
  expect(step(3).hits).toBe(1);
  expect(step(3).pitch).toBeLessThan(0);
  expect(step(0).hits).toBe(2);
  expect(step(0).hits).toBe(0);
  expect(step(0).lift).toBeCloseTo(RISE_M, 4);
  expect(step(-3).pitch).toBeGreaterThan(0);
  expect(step(-5).contact).toBe(false);
});

test('school bumps work in reverse and respect tile and road edges', () => {
  const ride = createBumpRide([[0, 0, 1.65, 3, Math.PI / 2]], []);
  expect(ride.step(0, -2, 0, 2.6, () => false).hits).toBe(0);
  expect(ride.step(4, -2, 0, 2.6, null).hits).toBe(0);
  expect(ride.step(0, -2, 0, 2.6, null).hits).toBe(2);
  expect(ride.step(0, -1.3, 0, 2.6, null).lift).toBeGreaterThan(0);
  expect(ride.step(0, 0, 0, 2.6, null).hits).toBe(1);
  ride.reset();
  expect(ride.ride.lift).toBe(0);
});

test('motor note rises under load and falls on a shift, EVs have a separate hum and tyre sound', () => {
  expect(engineHz(8, 1300, 1)).toBeGreaterThan(engineHz(8, 1300, 0));
  expect(engineHz(10, 1300, 1)).toBeLessThan(engineHz(8, 1300, 1));
  const audio = createAudioEngine({ audioContext: null, storage: null, gestureTarget: null });
  const motor = createMotorSound(audio);
  const log = () => audio.debug().played.map(e => e.sound);
  motor(0.1, 0, 0, 1300, false);
  motor(0.1, 12, 1, 1300, true);
  playBump(audio, 10);
  expect(log()).toEqual(['car-engine', 'ev-hum', 'car-tyres', 'road-bump']);
  audio.setMuted(true);
  motor(0.1, 16, 1, 1300, false);
  playBump(audio, 10);
  expect(log()).toHaveLength(4);
  audio.dispose();
});
