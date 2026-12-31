// The law in the running game and a player over the street: on a car, on a low roof, on a high one.
import { beforeEach, expect, test } from 'bun:test';
import type { Driving } from '../../src/app/driving';
import { createLaw } from '../../src/app/law';
import type { Officer } from '../../src/render/pedestrian-officers';
import { fakeGame, stored, usePage } from './custody-page';

usePage();
beforeEach(() => stored.clear());

const STEP_S = 0.1;
/** A garage of 6 by 8 m round the player. */
const garage = (x: number, z: number): boolean => Math.abs(x) < 3 && Math.abs(z) < 4;

/** Two stars, with every officer 20 m to the east, the player `height` over the street. */
function chase(height: number, walls = true) {
  const none = (): undefined => undefined;
  const goals: { x: number; z: number }[] = [];
  const at = { x: 0, y: height, z: 0, yaw: 0 };
  let east = 25;
  // Officers never appear in plain view, so the garage stands until they are there.
  let standing = true;
  const addOfficer = (id: number): Officer => ({
    id,
    get x() {
      return east;
    },
    ...{ y: 0, z: 0, yaw: 0, act: none, down: () => false, patrol: none },
    walkTo: (x, z) => void goals.push({ x, z }),
    ...{ stand: none, place: none, remove: none },
  });
  const { session } = fakeGame({
    pedestrians: { calm: none, panic: none, people: () => [], addOfficer, handOf: none },
    collision: {
      collideCircle: (x: number, z: number) => ({ hit: standing && garage(x, z) }),
      ...{ fenced: () => false, isClear: () => false, setSolid: none, removeSolid: none },
      walkHeight: () => 0,
    },
    patrolAttempt: {},
    ...{ surface: { roads: [] }, surfaceIndex: { heightAt: () => 0 }, current: at },
  });
  Object.assign(session.walker!, {
    ...{ aloft: () => at.y > 0, riding: () => false, climbing: () => false, groundAt: () => 0 },
  });
  Object.assign(session.playerCamera.body, { raise: none });
  const law = createLaw(session, () => ({}) as Driving);
  session.law = law;
  const wait = (seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / STEP_S); i++) law.update(STEP_S);
  };
  at.y = 0;
  for (let i = 0; i < 100 && law.state().officers.length === 0; i++) wait(1);
  while (law.stars() < 2) law.offence('hitOfficer');
  // One more comes for the stars.
  wait(1.5);
  expect(law.state().officers.length).toBeGreaterThan(1);
  standing = walls;
  goals.length = 0;
  at.y = height;
  east = 20;
  return { law, wait, goals, at, officersAt: (x: number) => void (east = x) };
}

test('on a low roof the player is seen by its wall and nobody arrests them', () => {
  const { law, wait, goals } = chase(2.4);
  wait(20);
  expect(law.state()).toMatchObject({ seen: true, arrested: false, stars: 2 });
  // Each has a place of their own by the wall, none of them in it.
  expect(goals.length).toBeGreaterThan(20);
  for (const { x, z } of goals.slice(-20)) {
    expect(garage(x, z)).toBeFalse();
    expect(Math.hypot(x, z)).toBeLessThan(9);
  }
});

test('down from the roof they are arrested', () => {
  const { law, wait, at, officersAt } = chase(2.4, false);
  wait(5);
  expect(law.detained()).toBeFalse();
  at.y = 0;
  officersAt(1);
  wait(5);
  expect(law.detained()).toBeTrue();
});

test('on a car an officer beside it reaches them', () => {
  const { law, wait, officersAt } = chase(1.4, false);
  officersAt(1);
  wait(5);
  expect(law.detained()).toBeTrue();
});

test('a high roof hides, and so do officers too far off to see the wall', () => {
  const high = chase(12);
  high.wait(2);
  expect(high.law.state().seen).toBeFalse();
  const far = chase(2.4);
  far.officersAt(120);
  far.wait(90);
  expect(far.law.state()).toMatchObject({ seen: false, stars: 0, arrested: false });
});
