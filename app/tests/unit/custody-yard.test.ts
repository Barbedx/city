// The yard of the station in the running game: when the clock stands still, and every way out.
import { describe, expect, test } from 'bun:test';
import { createCustody, type Custody } from '../../src/app/custody';
import type { Driving } from '../../src/app/driving';
import { AWAY_S, BIN, IDLE_MOST_S, LITTER, WORK_STAND } from '../../src/police/community-work';
import { SENTENCE_S } from '../../src/police/detention';
import { STONES } from '../../src/police/stones';
import { toLocal } from '../../src/site/police/plan';
import { element, fakeGame, press, stored, usePage, type FakeElement } from './custody-page';

usePage();

const STEP_S = 0.1;
const KEY = 'bell.detention';
const OUTSIDE = { u: 10, v: -13 };

/** A player in the yard with one last thing to do, as after a reload. */
function working(
  job: 'work' | 'stones',
  early?: (game: ReturnType<typeof fakeGame>, custody: Custody) => void,
) {
  stored.clear();
  stored.set(
    KEY,
    JSON.stringify({
      yard: job,
      fine: 50,
      work: job === 'work' ? '02222222' : '00000000',
      stones: job === 'stones' ? '1000' : '4444',
    }),
  );
  const game = fakeGame();
  const { session, solids, go, fall } = game;
  const custody = createCustody(session, () => ({}) as Driving);
  /** Plays on until `done`; the seconds it took, at most `mostS`. */
  const until = (done: () => boolean, mostS: number): number => {
    let steps = 0;
    while (!done() && steps * STEP_S < mostS) {
      ran = custody.update(STEP_S) || ran;
      steps++;
    }
    return steps * STEP_S;
  };
  let ran = false;
  const wait = (seconds: number): void => void until(() => false, seconds);
  early?.(game, custody);
  until(() => custody.phase() === 'work', 10);
  return {
    custody,
    session,
    solids,
    go,
    until,
    wait,
    where: () => toLocal(game.at().x, game.at().z),
    ran: () => ran,
    fall,
    caption: () => {
      const box = element('bell-custody');
      return box.hidden ? null : (box.children[1] as FakeElement).textContent;
    },
    /** Does the last thing; the case is closed then. */
    finish(): void {
      if (job === 'work') {
        go(LITTER[0]!);
        wait(0.5);
        go(BIN);
        wait(0.5);
        press('Digit2');
      } else {
        go({ u: STONES[0]!.u, v: STONES[0]!.v - 1 });
        wait(0.5);
        press('KeyF');
      }
      until(() => custody.phase() !== 'work', 10);
    },
  };
}

describe.each(['work', 'stones'] as const)('the yard, %s', job => {
  test('a finished work closes the case and lets the player go', () => {
    const game = working(job);
    expect(game.custody.phase()).toBe('work');
    game.finish();
    expect(game.custody.phase()).toBe('closed');
    expect(game.caption()).toContain('Справу закрито');
    expect(game.until(() => !game.custody.active(), 30)).toBeCloseTo(4, 0);
    expect([game.custody.active(), game.ran(), game.caption()]).toEqual([false, false, null]);
    expect([stored.has(KEY), game.solids.size]).toEqual([false, 0]);
  });

  test('walking out through the gate after the end does not hold the player', () => {
    const game = working(job);
    game.finish();
    game.wait(1);
    game.go(OUTSIDE);
    expect(game.until(() => !game.custody.active(), 30)).toBeCloseTo(3, 0);
    expect([game.custody.active(), game.ran(), game.caption()]).toEqual([false, false, null]);
    // Where they went, not back at the door.
    expect(game.where().v).toBeCloseTo(OUTSIDE.v);
  });

  test('outside the gate during the work there is time to come back', () => {
    const game = working(job);
    game.go(OUTSIDE);
    game.wait(AWAY_S - 2);
    expect(game.caption()).toStartWith('Повернись у двір!');
    game.go(WORK_STAND);
    game.wait(1);
    expect([game.custody.phase(), game.ran()]).toEqual(['work', false]);
    expect(game.caption()).not.toContain('Повернись');
    // The next time counts anew.
    game.go(OUTSIDE);
    game.wait(AWAY_S - 2);
    expect(game.custody.phase()).toBe('work');
  });

  test('staying outside is an escape', () => {
    const game = working(job);
    game.go(OUTSIDE);
    expect(game.until(() => game.ran(), 30)).toBeCloseTo(AWAY_S, 0);
    expect([game.custody.active(), stored.has(KEY), game.solids.size]).toEqual([false, false, 0]);
    expect(game.where().v).toBeCloseTo(OUTSIDE.v);
  });

  test('standing about ends in the cell for the part not done', () => {
    const game = working(job);
    expect(game.until(() => game.custody.phase() !== 'work', 90)).toBeCloseTo(IDLE_MOST_S, 0);
    expect([game.custody.phase(), game.ran(), game.solids.size]).toEqual(['cell', false, 0]);
    // An eighth of the litter, or a sixteenth of the blows: never less than ten seconds.
    expect(game.custody.leftS()).toBeCloseTo(10, 0);
    expect(game.custody.leftS()).toBeLessThan(SENTENCE_S);
  });

  test('somebody knocked out wakes up elsewhere and is brought back to the work', () => {
    const game = working(job);
    const rest = stored.get(KEY);
    game.fall('beaten');
    game.custody.knockedOut();
    game.wait(5);
    game.go({ u: 200, v: -90 });
    game.wait(1);
    game.fall(null);
    game.wait(STEP_S);
    expect([game.custody.phase(), game.ran(), stored.get(KEY)]).toEqual(['work', false, rest]);
    expect(game.where().u).toBeCloseTo(WORK_STAND.u);
    expect(game.where().v).toBeCloseTo(WORK_STAND.v);
    // Once only, and the work can be finished.
    game.go(OUTSIDE);
    game.wait(1);
    expect(game.where().v).toBeCloseTo(OUTSIDE.v);
    game.finish();
    expect(game.custody.phase()).toBe('closed');
  });

  test('a knockout before the town of a reload is ready is none either', () => {
    const game = working(job, ({ fall }, custody) => {
      fall('beaten');
      custody.knockedOut();
    });
    expect(game.custody.phase()).toBe('work');
    game.go({ u: 200, v: -90 });
    game.fall(null);
    game.wait(STEP_S);
    expect(game.where().u).toBeCloseTo(WORK_STAND.u);
  });

  test('knocked out after the end, the player stays free where they wake up', () => {
    const game = working(job);
    game.finish();
    game.fall('beaten');
    game.custody.knockedOut();
    game.go({ u: 200, v: -90 });
    game.wait(8);
    // Nothing ends under somebody who lies on the ground.
    expect(game.custody.phase()).toBe('closed');
    game.fall(null);
    expect(game.until(() => !game.custody.active(), 30)).toBeLessThan(4.5);
    expect([game.custody.active(), game.ran()]).toEqual([false, false]);
    expect(game.where().u).toBeCloseTo(200, 0);
  });

  test('a fall by a car stops the clocks and the work goes on', () => {
    const game = working(job);
    game.wait(IDLE_MOST_S - 5);
    game.fall('car');
    game.wait(20);
    game.fall(null);
    game.wait(1);
    expect(game.custody.phase()).toBe('work');
  });
});
