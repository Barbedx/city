import { expect, test } from 'bun:test';
import { Cabin } from '../../src/bus/cabin';
import { placesOf, ROW_M } from '../../src/bus/seats';

test('city ride starts seated; walk from a window up the aisle and sit across it', () => {
  const c = new Cabin('city', 0);
  const seat = c.position;
  expect(seat.seated).toBeTrue();
  expect(seat.x).toBeLessThan(0);
  c.step(1, 1, 0, false);
  expect(c.position).toBe(seat);
  c.step(0.01, 0, 0, true);
  expect(c.position).toMatchObject({ seated: false, x: 0, z: seat.z });
  for (let step = 0; step < 60; step++) c.step(1 / 60, 1, 0, false);
  expect(c.position.z).toBeCloseTo(seat.z - 1.45);
  expect(c.here.seated).toBeFalse();
  c.step(0.01, 0, 1, false);
  c.step(0.01, 0, 0, true);
  expect(c.position.seated).toBeTrue();
  expect(c.position.z).toBeCloseTo(seat.z - 2 * ROW_M);
  expect(c.position.x).toBeGreaterThan(0);
  expect(c.speed).toBe(0);
});

test('the aisle ends short of the driver and rear bench; no speed against the end', () => {
  const c = new Cabin('city', 0);
  c.step(0, 0, 0, true);
  for (const sign of [1, -1]) {
    c.step(15, sign, 0, false);
    c.step(0.1, sign, 0, false);
    expect(c.speed).toBe(0);
    expect(Math.abs(c.position.z)).toBeLessThan(4.2);
  }
});

test('a single key press selects one seat, not the next seat each frame', () => {
  const c = new Cabin('city', 0);
  for (let i = 0; i < 60; i++) c.step(0.016, 0, 1, false);
  expect(c.position).toBe(placesOf('city')[1]!);
});
