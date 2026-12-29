// The open case in the running game: a reload in the middle of a chase, an officer who knows the
// face, coming to the station, and the switch of the scenario.
import { beforeEach, describe, expect, test } from 'bun:test';
import type { Driving } from '../../src/app/driving';
import { createLaw } from '../../src/app/law';
import type { Officer } from '../../src/render/pedestrian-officers';
import { element, fakeGame, stored, usePage, type FakeElement } from './custody-page';

usePage();
beforeEach(() => stored.clear());

const STEP_S = 0.1;
const CASE = 'bell.case';
const OWED = 'bell.owed';
const FAR = { x: 5000, z: 0 };

/** The town with officers who stand where the test puts them. */
function town() {
  const none = (): undefined => undefined;
  /** Where every officer stands; null = where the town has put them. */
  let post: { x: number; z: number } | null = null;
  const addOfficer = (id: number, x: number, z: number): Officer => ({
    id,
    get x() {
      return post?.x ?? x;
    },
    y: 0,
    get z() {
      return post?.z ?? z;
    },
    yaw: 0,
    act: none,
    down: () => false,
    patrol: none,
    walkTo: none,
    stand: none,
    place: none,
    remove: none,
  });
  const game = fakeGame({
    pedestrians: { calm: none, panic: none, people: () => [], addOfficer },
    collision: {
      collideCircle: () => ({ hit: false }),
      fenced: () => false,
      // No free place for the patrol car: an arrest begins at the desk.
      isClear: () => false,
      setSolid: none,
      removeSolid: none,
      walkHeight: () => 0,
    },
    // Only the officers: no cars and no army.
    patrolAttempt: {},
    surface: { roads: [] },
    surfaceIndex: { heightAt: () => 0 },
  });
  const { session } = game;
  Object.assign(session.walker!, { aloft: () => false });
  Object.assign(session.playerCamera.body, { raise: none });
  const law = createLaw(session, () => ({}) as Driving);
  session.law = law;
  const station = session.station!;
  Object.assign(station, {
    leave: () => ({ x: 0, y: 0, z: 0, yaw: 0 }),
    streetPose: () => ({ x: 0, z: 0, yaw: 0 }),
  });
  const wait = (seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / STEP_S); i++) law.update(STEP_S);
  };
  // The first officer needs a random place far enough from the player.
  for (let i = 0; i < 100 && law.state().officers.length === 0; i++) wait(1);
  return {
    law,
    session,
    game,
    wait,
    /** Every officer goes this far from the player. */
    officersAt: (metres: number) =>
      void (post = { x: session.current!.x + metres, z: session.current!.z }),
    /** So many stars, before their eyes. */
    chase(stars: number): void {
      this.officersAt(12);
      while (law.stars() < stars) law.offence('hitOfficer');
      wait(STEP_S);
    },
    lose(): void {
      post = FAR;
      for (let i = 0; i < 2000 && law.stars() > 0; i++) law.update(STEP_S);
      wait(STEP_S);
    },
    enterStation(): void {
      session.site = station;
      law.update(STEP_S);
    },
    chip: () => {
      const box = element('bell-wanted');
      return box.hidden ? null : box.children.map(c => (c as FakeElement).textContent).join(' ');
    },
    offer: (): { work: string; stones: string; fine: number } =>
      JSON.parse(stored.get('bell.detention')!),
  };
}

describe('a reload', () => {
  test('in the middle of a chase leaves the case open', () => {
    const before = town();
    before.chase(3);
    const stars = before.law.stars();
    expect(before.law.state().caseStars).toBe(0);
    expect(stored.get(CASE)).toBe(String(stars));

    const after = town();
    after.officersAt(500);
    expect([after.law.stars(), after.law.state().caseStars]).toEqual([0, stars]);
    expect(after.chip()).toContain('Справа відкрита');
    expect(stored.get(CASE)).toBe(String(stars));
  });

  test('with one star has nothing to keep', () => {
    const { law, wait, officersAt } = town();
    officersAt(12);
    law.offence('hit');
    wait(STEP_S);
    expect([law.stars(), stored.has(CASE)]).toEqual([1, false]);
  });

  test('after an escape from the work keeps the case and the part done', () => {
    stored.set(OWED, JSON.stringify({ work: '22220000', stones: '4444' }));
    stored.set(CASE, '2');
    const { law, wait, offer } = town();
    expect(law.arrest()).toBe(true);
    wait(STEP_S);
    expect([offer().work, offer().stones]).toEqual(['22220000', '4444']);
    expect(law.state().sentenceLeftS).toBe(30);
    expect(stored.has(CASE)).toBe(false);
  });

  test('with a broken store starts clean', () => {
    stored.set(OWED, '{"work":"x"}');
    stored.set(CASE, '9');
    const { law, offer } = town();
    expect(law.state().caseStars).toBe(0);
    law.arrest();
    expect(offer().work).toBe('00000000');
  });
});

describe('the open case', () => {
  test('stays when the stars go out, and an arrest closes it', () => {
    const game = town();
    const { law, lose } = game;
    game.chase(2);
    lose();
    expect([law.stars(), law.state().caseStars, stored.get(CASE)]).toEqual([0, 2, '2']);
    law.arrest();
    expect([law.state().caseStars, stored.has(CASE)]).toEqual([0, false]);
  });

  test('outlives a knockout, which takes the stars of a chase as before', () => {
    stored.set(CASE, '3');
    const game = town();
    game.chase(2);
    game.law.forget();
    game.officersAt(500);
    game.wait(1);
    const { stars, caseStars } = game.law.state();
    expect([stars, caseStars, stored.get(CASE)]).toEqual([0, 3, '3']);
    expect(game.chip()).toContain('Справа відкрита');

    // Without a case from before nothing is left, also after a reload.
    stored.clear();
    const first = town();
    first.chase(3);
    expect(stored.has(CASE)).toBe(true);
    first.law.forget();
    expect(stored.has(CASE)).toBe(false);
    first.officersAt(500);
    first.wait(1);
    expect([first.law.stars(), first.law.state().caseStars]).toEqual([0, 0]);
  });

  test('stays after a knockout in the chase for a work the player ran from', () => {
    const owed = JSON.stringify({ work: '22220000', stones: '4444' });
    stored.set(OWED, owed);
    const game = town();
    game.chase(2);
    game.law.forget();
    game.officersAt(500);
    game.wait(1);
    const { stars, caseStars } = game.law.state();
    expect([stars, caseStars, stored.get(CASE), stored.get(OWED)]).toEqual([0, 2, '2', owed]);
    expect(game.chip()).toContain('робота не закінчена');
  });

  test('an officer who looks at the player for two seconds knows them', () => {
    stored.set(CASE, '3');
    const { law, wait, officersAt } = town();
    officersAt(30);
    wait(5);
    expect(law.stars()).toBe(0);
    officersAt(10);
    wait(1.5);
    expect(law.stars()).toBe(0);
    wait(1);
    expect(law.stars()).toBe(1);
    // The arrest is for the case, not for the one star.
    law.arrest();
    expect(JSON.parse(stored.get('bell.detention')!).work).toHaveLength(12);
  });
});

describe('coming to the station', () => {
  test('costs half of the work, half of the cell and a smaller fine', () => {
    for (const stars of [2, 3, 4, 5]) {
      stored.clear();
      stored.set(CASE, String(stars));
      const caught = town();
      caught.law.arrest();
      const arrest = caught.offer();
      const sentence = caught.law.state().sentenceLeftS;

      stored.clear();
      stored.set(CASE, String(stars));
      const { law, enterStation, offer } = town();
      enterStation();
      expect([law.custodyPhase(), stored.has(CASE)]).toEqual(['desk', false]);
      const left = (work: string): number => [...work].filter(place => place !== '2').length;
      const whole = (stones: string): number => [...stones].filter(blows => blows !== '0').length;
      expect(left(offer().work)).toBeLessThanOrEqual(left(arrest.work) / 2);
      expect(whole(offer().stones)).toBeLessThanOrEqual(Math.ceil(whole(arrest.stones) / 2));
      expect(offer().fine).toBeLessThan(arrest.fine);
      expect(law.state().sentenceLeftS).toBeLessThan(sentence);
    }
  });

  test('spares nothing of the rest of a work the player ran from, however often', () => {
    const rest = { work: '22220000', stones: '0044' };
    stored.set(OWED, JSON.stringify(rest));
    for (let i = 0; i < 3; i++) {
      stored.set(CASE, '2');
      stored.delete('bell.detention');
      const { law, enterStation, offer, chip, wait } = town();
      wait(STEP_S);
      expect(chip()).toContain('робота не закінчена');
      expect(chip()).not.toContain('менше');
      enterStation();
      expect(law.custodyPhase()).toBe('desk');
      expect(offer()).toMatchObject({ ...rest, fine: 100 });
    }
  });

  test('with stars on is an arrest like any other, without the ride', () => {
    for (const open of [null, '3']) {
      stored.clear();
      if (open) stored.set(CASE, open);
      const game = town();
      game.chase(3);
      game.enterStation();
      expect(game.law.custodyPhase()).toBe('desk');
      expect(game.offer()).toMatchObject({ work: '0'.repeat(12), stones: '44444', fine: 200 });
      expect(game.law.state().sentenceLeftS).toBe(60);
      expect(stored.has(CASE)).toBe(false);
    }
  });

  test('is shorter in the cell too when the works are switched off', () => {
    stored.set(CASE, '2');
    const { law, session, enterStation } = town();
    session.scenarios.communityWork = false;
    enterStation();
    expect(law.state().sentenceLeftS).toBeCloseTo(30);
    expect(stored.get('bell.detention')).toBe('30');
  });

  test('with nothing on them is only a visit', () => {
    const { law, enterStation } = town();
    enterStation();
    expect(law.detained()).toBe(false);
  });
});

describe('the scenario switched off', () => {
  test('drops the case and the chase leaves none', () => {
    stored.set(CASE, '3');
    const game = town();
    const { law, session, wait, lose } = game;
    session.scenarios.fairChase = false;
    wait(STEP_S);
    expect([law.state().caseStars, stored.has(CASE)]).toEqual([0, false]);
    game.chase(3);
    expect(stored.has(CASE)).toBe(false);
    lose();
    expect([law.state().caseStars, stored.has(CASE)]).toEqual([0, false]);
  });

  test('in the middle of a chase forgets what was stored, and so do the police', () => {
    for (const id of ['fairChase', 'police'] as const) {
      const game = town();
      const { session, wait } = game;
      game.chase(3);
      expect(stored.has(CASE)).toBe(true);
      session.scenarios[id] = false;
      wait(STEP_S);
      expect(stored.has(CASE)).toBe(false);
    }
  });

  test('the station is only a house then', () => {
    const game = town();
    const { law, session, enterStation } = game;
    session.scenarios.fairChase = false;
    game.chase(2);
    enterStation();
    expect(law.detained()).toBe(false);
  });
});
