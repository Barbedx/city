import { expect, test } from 'bun:test';
import { createBusRide } from '../../src/app/bus-ride';
import type { BusAt, BusWorld } from '../../src/app/buses';
import type { Session } from '../../src/app/session';

test('offer the fare and the touch action only where that very bus accepts a ticket', () => {
  const state = { doors: 0.474, stop: 1 as number | null, next: 0 };
  const pose = { x: 0, z: 0, yaw: 0, state };
  const at = {
    line: { route: { number: '1', kind: 'city', fare: 10, stops: [{ towards: 'Вокзал' }] } },
    bus: 0,
  } as unknown as BusAt;
  const position = { x: 2.1, z: -3.9 };
  let enabled = false;
  const s = {
    onFoot: () => true,
    touchControls: {
      setCanEnter: (value: boolean) => {
        enabled = value;
      },
    },
    walker: { aloft: () => false, riding: () => false, get: () => position },
  } as unknown as Session;
  const bus = createBusRide(s, {
    pose: () => pose,
    near: () => [at],
    lines: [],
  } as unknown as BusWorld);
  let writes = 0,
    display = '';
  const hint = {
    style: { display: 'none' },
    get textContent() {
      return display;
    },
    set textContent(t: string) {
      writes++;
      display = t;
    },
  } as HTMLElement;
  function check(canEnter: boolean) {
    bus.prompt(hint, at);
    expect(enabled).toBe(canEnter);
    expect(display.startsWith('G')).toBe(canEnter);
    expect(hint.style.display).toBe('');
    expect(display).toContain('№1');
  }
  check(false);
  state.doors = 0.5;
  check(true);
  expect(display).toContain('10 ₴');
  expect(display).toContain('Вокзал');
  const before = writes;
  for (let i = 0; i < 60; i++) check(true);
  expect(writes).toBe(before);
  state.doors = 1;
  position.z = 4.64;
  check(false);
  position.z = 0.6;
  check(true);
  position.x = -1.9;
  check(false);
  position.x = 2.1;
  state.stop = null;
  check(false);
});
