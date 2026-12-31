// Two moves share the jump key: on the go a fence up to 2 m is mantled (context/mantle.ts) and one
// stands on it; from a standstill, and higher up, one climbs over (context/climb-over.ts).
import { expect, test } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';
import type { FenceThing } from '../../src/drive/fences';
import { createHelicopterWorld } from '../../src/drive/helicopter-obstacles';
import { createCityWalker } from '../../src/drive/onfoot';
import { roofHeights } from '../../src/drive/roof-walk';
import { createWaterField } from '../../src/drive/water-field';
import { BUTTON } from '../../src/game/state';

const flat = (): number => 0;
const panel = (height: number): FenceThing => ({
  key: 'fence',
  kind: 'fence',
  minY: 0,
  maxY: height,
  box: { cx: 0, cz: -1, hu: 2, hv: 0.06, ux: 1, uz: 0, vx: 0, vz: 1 },
});

/** One press of the jump key before a fence; which moves ran, frame by frame, and the end. */
function press(height: number, forward: number | null, free = true) {
  const heights = [0, 0, 0].map(() => [0, 0, 0]);
  const city = createCityCollision({
    terrain: { x0: -200, z0: -200, cell: 200, n: 2, heights },
    buildings: [],
  });
  const fence = panel(height);
  city.setThings((_x, _z, _r, visit) => visit(fence));
  const world = createHelicopterWorld({ surface: { buildings: [] }, groundAt: flat });
  const heli = { cx: 90, cz: 90, hu: 1, hv: 1, ux: 1, uz: 0, vx: 0, vz: 1 };
  const nowhere = { x: 90, y: 0, z: 90, yaw: 0 };
  const w = createCityWalker(city, createWaterField(), flat, undefined, undefined, () =>
    free ? { roofs: world, heights: () => roofHeights(world, nowhere, heli) } : null,
  );
  w.place(0, 0, 0);
  const moves = new Set<string>();
  const run = (frames: number, buttons = 0, ahead = 0) => {
    for (let i = 0; i < frames; i++) {
      const at = w.step({ seq: 0, yaw: 0, strafe: 0, forward: ahead, buttons }, 1 / 30);
      if (at.mantle && w.clambering()) moves.add('both at once');
      if (at.mantle) moves.add('mantle');
      if (w.clambering()) moves.add('climb');
    }
    return w.get();
  };
  if (forward !== null) run(1, BUTTON.JUMP, forward);
  return { w, run, moves };
}

test('on the go a fence up to 2 m is mantled, and the held key starts nothing more', () => {
  for (const height of [1.5, 1.8, 2]) {
    const { run, moves } = press(height, 1);
    const top = run(90, BUTTON.JUMP);
    expect([...moves]).toEqual(['mantle']);
    expect(top.y).toBeCloseTo(height + 0.01);
    expect(top.z).toBeCloseTo(-1);
  }
});

test('from a standstill the same fence is climbed over', () => {
  for (const height of [1.5, 1.8, 2]) {
    const { run, moves } = press(height, 0);
    const beyond = run(120, BUTTON.JUMP);
    expect([...moves]).toEqual(['climb']);
    expect(beyond.grounded).toBeTrue();
    expect(beyond.z).toBeLessThan(-1.3);
    expect(beyond.y).toBeLessThan(0.1);
  }
});

test('a fence over 2 m is climbed over on the go too', () => {
  const { run, moves } = press(2.4, 1);
  const beyond = run(120);
  expect([...moves]).toEqual(['climb']);
  expect(beyond.z).toBeLessThan(-1.3);
  expect(beyond.y).toBeLessThan(0.1);
});

test('on top of a mantled fence the key is an ordinary jump, and one comes down', () => {
  const { w, run, moves } = press(1.8, 1);
  run(90);
  expect(w.climbAhead()).toBeNull();
  run(1, BUTTON.JUMP);
  run(60);
  expect(w.takeRefusal()).toBeNull();
  expect([...moves]).toEqual(['mantle']);
  const down = run(60, 0, 1);
  expect(down.grounded).toBeTrue();
  expect(down.y).toBeLessThan(0.1);
});

test('where climbing is forbidden the mantle stays what it was', () => {
  expect([...press(1.8, 0, false).moves]).toEqual([]);
  const { run, moves } = press(1.8, 1, false);
  run(90);
  expect([...moves]).toEqual(['mantle']);
});

test('sit astride a narrow mantled lip and stand on it again', () => {
  const { w, run } = press(1.8, 1);
  run(90);
  expect(w.sit()).toBeTrue();
  const seated = run(45);
  expect(seated.sitting?.dangling).toBeTrue();
  expect(seated.z).toBeCloseTo(-1);
  w.stand();
  const up = run(40);
  expect(up.grounded).toBeTrue();
  expect(up.y).toBeCloseTo(1.8, 1);
});

test('sit from below uses the pull-up, not a teleport', () => {
  const { w, run, moves } = press(1.7, null);
  expect(w.sit()).toBeTrue();
  expect(run(3).mantle).toBeTruthy();
  expect(run(100).sitting?.share).toBe(1);
  expect(moves.has('mantle')).toBeTrue();
  expect(press(4, null).w.sit()).toBeFalse();
});
