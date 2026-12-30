import { describe, expect, test } from 'bun:test';
import {
  CASE_STARS,
  createPursuit,
  DOOR_WAIT_S,
  KNOWN_AFTER_S,
  parseCase,
  stepCase,
  stepDoor,
  stepKnown,
  type Pursuit,
} from '../../src/police/open-case';
import {
  addHeat,
  createWanted,
  INDOOR_STAR_COOL_S,
  MAX_STARS,
  starsOf,
  stepWanted,
} from '../../src/police/wanted';

const DOOR = { x: 5, z: 7 };
const DT = 0.1;
/** Seconds the police wait while the player stays inside. */
function wait(pursuit: Pursuit, seen: boolean, stars = 3): number {
  let seconds = 0;
  // After the first step nobody sees the player any more.
  for (let look = seen; stepDoor(pursuit, DT, DOOR, look, stars); look = false) seconds += DT;
  return seconds;
}

describe('a door the police saw', () => {
  test('is watched, but not for ever', () => {
    const pursuit = createPursuit();
    const seconds = wait(pursuit, true);
    expect(seconds).toBeGreaterThan(DOOR_WAIT_S - 1);
    expect(seconds).toBeLessThanOrEqual(DOOR_WAIT_S);
    // Staying inside does not start it again.
    expect(stepDoor(pursuit, DT, DOOR, true, 3)).toBe(false);
  });

  test('a door nobody saw is an honest hiding place', () => {
    expect(wait(createPursuit(), false)).toBe(0);
  });

  test('coming out ends the wait, and running in again before their eyes starts it anew', () => {
    const pursuit = createPursuit();
    stepDoor(pursuit, DT, DOOR, true, 2);
    expect(stepDoor(pursuit, DT, null, true, 2)).toBe(false);
    expect(pursuit.door).toBeNull();
    expect(stepDoor(pursuit, DT, DOOR, true, 2)).toBe(true);
  });

  test('without stars nobody waits', () => {
    expect(wait(createPursuit(), true, 0)).toBe(0);
  });

  test('the stars hold during the wait and go out after it', () => {
    const pursuit = createPursuit();
    const wanted = createWanted();
    addHeat(wanted, 1000);
    const { heat } = wanted;
    let seconds = 0;
    for (let look = true; starsOf(wanted.heat) > 0 && seconds < 200; look = false) {
      const waiting = stepDoor(pursuit, DT, DOOR, look, starsOf(wanted.heat));
      if (waiting) expect(wanted.heat).toBe(heat);
      stepWanted(wanted, DT, waiting, true);
      seconds += DT;
    }
    expect(seconds).toBeGreaterThan(DOOR_WAIT_S + INDOOR_STAR_COOL_S * (MAX_STARS - 1));
    expect(seconds).toBeLessThan(60);
  });
});

describe('an open case', () => {
  const lose = (...stars: number[]): Pursuit => {
    const pursuit = createPursuit();
    for (const now of stars) stepCase(pursuit, now);
    return pursuit;
  };

  test('stays after a chase of two stars, with the most there were', () => {
    expect(lose(2, 1, 0).caseStars).toBe(CASE_STARS);
    expect(lose(1, 4, 3, 1, 0).caseStars).toBe(4);
  });

  test('one star leaves nothing behind, and does not close an older case', () => {
    expect(lose(1, 0).caseStars).toBe(0);
    expect(lose(3, 0, 1, 0).caseStars).toBe(3);
  });

  test('is told once', () => {
    const pursuit = createPursuit();
    stepCase(pursuit, 2);
    expect([stepCase(pursuit, 0), stepCase(pursuit, 0)]).toEqual([true, false]);
  });

  test('an officer has to look for a while to know the face', () => {
    const pursuit = createPursuit(2);
    const steps = Math.round(KNOWN_AFTER_S / DT);
    for (let i = 0; i < steps - 2; i++) expect(stepKnown(pursuit, DT, true)).toBe(false);
    expect(stepKnown(pursuit, DT, false)).toBe(false);
    let looks = 1;
    while (!stepKnown(pursuit, DT, true)) looks++;
    expect(Math.abs(looks - steps)).toBeLessThanOrEqual(1);
  });

  test('without a case nobody is recognised', () => {
    const pursuit = createPursuit();
    for (let i = 0; i < 100; i++) expect(stepKnown(pursuit, DT, true)).toBe(false);
  });

  test('comes back from the storage only whole', () => {
    expect(['2', '5'].map(parseCase)).toEqual([2, 5]);
    expect([null, '', '1', '6', 'x', '2.5'].map(parseCase)).toEqual([0, 0, 0, 0, 0, 0]);
  });
});
