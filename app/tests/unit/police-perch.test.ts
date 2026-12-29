import { expect, test } from 'bun:test';
import { createForce, type ForceFrame } from '../../src/police/force';
import { createPerch, onLowRoof, withinReach } from '../../src/police/perch';
import type { Officer } from '../../src/render/pedestrian-officers';

/** A garage of 6 by 8 m round the origin. */
const garage = (x: number, z: number): boolean => Math.abs(x) < 3 && Math.abs(z) < 4;
const up = { x: 0.5, z: 0 };

test('a car is within reach, a low roof is waited under, a high one hides', () => {
  const kinds = [0, 0.9, 1.45, 1.89, 1.9, 2.4, 3.9, 4.99, 5, 12, Infinity, NaN].map(height =>
    withinReach(height) ? 'reach' : onLowRoof(height) ? 'wait' : 'hidden',
  );
  expect(kinds.join(' ')).toBe(
    'reach reach reach reach wait wait wait wait hidden hidden hidden hidden',
  );
});

test('who sees the wall sees the player over it, and the place to wait is outside', () => {
  const perch = createPerch();
  const asked: { x: number; z: number }[] = [];
  expect(perch.look(up, garage, wall => asked.push(wall) > 0)).toBeTrue();
  const at = perch.at()!;
  expect(asked).toEqual([at]);
  expect(garage(at.x, at.z)).toBeFalse();
  expect(Math.hypot(at.x - up.x, at.z - up.z)).toBeLessThan(6);
});

test('unseen from the start nobody waits; once seen they stay by the wall', () => {
  const perch = createPerch();
  expect(perch.look(up, garage, () => false)).toBeFalse();
  expect(perch.at()).toBeNull();
  perch.look(up, garage, () => true);
  const at = perch.at();
  // Out of sight for a moment, and a step to the side on the roof: the same place.
  expect(perch.look({ x: -0.5, z: 0.5 }, garage, () => false)).toBeFalse();
  expect(perch.at()).toEqual(at);
});

test('down from the roof, or the search over: nobody waits any more', () => {
  const perch = createPerch();
  perch.look(up, garage, () => true);
  expect(perch.look(null, garage, () => true)).toBeNull();
  expect(perch.at()).toBeNull();
  perch.look(up, garage, () => true);
  perch.clear();
  expect(perch.at()).toBeNull();
});

test('officers come to the wall, face the roof and nobody goes into the garage', () => {
  const officers: (Officer & { faced: { x: number; z: number } | null })[] = [];
  const force = createForce({
    add: () => null,
    clear: () => true,
    wet: () => false,
    barred: garage,
    way: () => null,
    random: () => 0.5,
  });
  for (const z of [20, 26]) {
    const officer = {
      ...{ id: z, x: 25, y: 0, z, yaw: 0, faced: null as { x: number; z: number } | null },
      ...{ act() {}, down: () => false, patrol() {}, place() {}, remove() {} },
      walkTo(x: number, toZ: number, mps: number, dt: number) {
        const far = Math.hypot(x - officer.x, toZ - officer.z) || 1;
        const share = Math.min(1, (mps * dt) / far);
        officer.x += (x - officer.x) * share;
        officer.z += (toZ - officer.z) * share;
        officer.faced = null;
      },
      stand(x: number, toZ: number) {
        officer.faced = { x, z: toZ };
      },
    };
    officers.push(officer);
  }
  const perch = createPerch();
  perch.look(up, garage, () => true);
  const frame: ForceFrame = {
    ...{ dt: 0.1, player: null, lastKnown: up, shore: perch.at(), stars: 3, centre: up },
  };
  for (let i = 0; i < 200; i++) {
    force.follow(officers, frame);
    for (const { x, z } of officers) expect(garage(x, z)).toBeFalse();
  }
  for (const officer of officers) {
    expect(Math.hypot(officer.x - up.x, officer.z - up.z)).toBeLessThan(9);
    expect(officer.faced).toEqual(up);
  }
});
