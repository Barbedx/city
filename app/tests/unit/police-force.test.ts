import { expect, test } from 'bun:test';
import { createForce, type ForceFrame } from '../../src/police/force';
import type { Officer } from '../../src/render/pedestrian-officers';

const fake = () => {
  const alive = new Set<Officer>();
  const force = createForce({
    add(_seed, x, z) {
      const officer: Officer = {
        id: alive.size,
        x,
        y: 0,
        z,
        down: () => false,
        patrol: () => {},
        walkTo: () => {},
        stand: () => {},
        place: () => {},
        yaw: 0,
        act: () => {},
        remove: () => void alive.delete(officer),
      };
      alive.add(officer);
      return officer;
    },
    clear: () => true,
    wet: () => false,
    barred: () => false,
    way: () => null,
    random: () => 0.9,
  });
  return { force, alive };
};
const frame = (stars: number): ForceFrame => ({
  dt: 1,
  player: { x: 100, z: 100 },
  lastKnown: stars ? { x: 100, z: 100 } : null,
  stars,
  centre: { x: 100, z: 100 },
});

test('one officer on the beat, one more for every two stars, none left behind', () => {
  const { force, alive } = fake();
  for (let i = 0; i < 5; i++) force.update(frame(0));
  expect(alive.size).toBe(1);
  for (let i = 0; i < 10; i++) force.update(frame(3));
  expect(alive.size).toBe(3);
  force.update(frame(0));
  expect(alive.size).toBe(1);
  force.clearAll();
  expect(alive.size).toBe(0);
});

/** Of these the fake officer cannot walk through. */
const walls = new WeakSet<object>();
const wall = (barred: (x: number, z: number) => boolean) => (walls.add(barred), barred);

/** A road along x with crossroads every 60 m; the way ends at the goal, as in the game. */
const chase = (
  from: { x: number; z: number },
  barred = (_x: number, z: number) => z > 3 && z < 5,
  crossroads = [0, 60, 120],
) => {
  const goal = { x: 120, z: 30 };
  let looked = 0;
  /** Walls stop the officer dead: nobody finds the way round for them. */
  const solid = walls.has(barred);
  const force = createForce({
    add: () => null,
    clear: () => false,
    wet: () => false,
    barred,
    way: at => {
      looked++;
      const far = crossroads.map(x => Math.hypot(x - at.x, at.z));
      const first = far.indexOf(Math.min(...far));
      return [...crossroads.slice(first).map(x => ({ x, z: 0 })), goal];
    },
    random: () => 0.9,
  });
  const to: { x: number; z: number }[] = [];
  const officer = {
    ...from,
    down: () => false,
    walkTo(this: { x: number; z: number }, x: number, z: number, mps: number, dt: number) {
      to.push({ x, z });
      const share = Math.min(1, (mps * dt) / Math.max(0.001, Math.hypot(x - this.x, z - this.z)));
      const [nx, nz] = [this.x + (x - this.x) * share, this.z + (z - this.z) * share];
      if (solid && barred(nx, nz)) return;
      [this.x, this.z] = [nx, nz];
    },
  } as unknown as Officer;
  const hunt = { ...frame(3), dt: 0.1, player: null, lastKnown: goal, centre: goal };
  const step = () => {
    force.follow([officer], hunt);
    force.update({ ...hunt, stars: 0, lastKnown: null });
  };
  return { officer, to, step, goal, looked: () => looked };
};

test('an officer on the road does not turn back to the crossroads when the way is looked for again', () => {
  const { officer, step, goal, looked } = chase({ x: 0, z: 1 });
  let last = 0;
  for (let i = 0; i < 700 && officer.z < 20; i++) {
    step();
    expect(officer.x).toBeGreaterThanOrEqual(last - 0.01);
    last = officer.x;
  }
  expect(looked()).toBeGreaterThan(3);
  expect(Math.hypot(officer.x - goal.x, officer.z - goal.z)).toBeLessThan(11);
});

test('the way begins at the crossroads for who is not on its first stretch', () => {
  const first = (x: number, z: number, barred?: (x: number, z: number) => boolean) => {
    const run = chase({ x, z }, barred);
    run.step();
    return run.to[0];
  };
  const behind = { x: 0, z: 0 };
  const ahead = { x: 60, z: 0 };
  const across = (_x: number, z: number) => z > 9 && z < 11;
  const fence = (_x: number, z: number) => Math.abs(z - 2) < 0.4 || (z > 9 && z < 11);
  expect(first(20, 0.3, across)).toEqual(ahead);
  // Beside the road one steps onto it first.
  expect(first(20, 3.5, across)).toEqual({ x: 20, z: 0 });
  // Aside of the road, before its beginning, and behind a fence along it.
  expect(first(20, -8)).toEqual(behind);
  expect(first(-10, 1)).toEqual(behind);
  expect(first(20, 3.5, fence)).toEqual(behind);
});

test('a goal that stays out of reach is given a new way every few seconds', () => {
  const run = chase({ x: 118, z: 0 });
  // Nobody gets through the wall: the officer stays on this side of it.
  for (let i = 0; i < 300; i++) {
    run.step();
    if (run.officer.z > 3) Object.assign(run.officer, { z: 3 });
  }
  expect(run.looked()).toBeGreaterThanOrEqual(6);
  expect(run.looked()).toBeLessThanOrEqual(9);
});

test('a fence that begins further along the road does not stop who came from beside it', () => {
  // Straight to the far crossroads the officer would run into its end.
  const run = chase(
    { x: 20, z: 3.5 },
    wall((x, z) => (x > 25 && z > 1.5 && z < 4 && x < 110) || (z > 9 && z < 11 && x < 115)),
  );
  for (let i = 0; i < 400 && run.officer.z < 12; i++) run.step();
  expect(run.officer.z).toBeGreaterThanOrEqual(12);
});

test('from the last crossroads the clear line to the goal is walked, not a barred one beside it', () => {
  // A gate on the line from the only crossroads to the goal at 120, 30; posts on both sides of it.
  const clearOf = (x: number, z: number) => Math.abs((x * 30 - z * 120) / Math.hypot(30, 120));
  const gate = wall((x, z) => x > 60 && x < 62 && clearOf(x, z) > 0.8);
  const run = chase({ x: 57, z: 57 / 4 + 3.4 }, gate, [0]);
  for (let i = 0; i < 200 && run.officer.x < 70; i++) run.step();
  expect(run.officer.x).toBeGreaterThanOrEqual(70);
  expect(run.looked()).toBe(1);
});

test('an officer who sees the player by a wall runs to the player, not back to the crossroads', () => {
  const player = { x: 100, z: 0 };
  const run = (barred: (x: number, z: number) => boolean) => {
    const to: { x: number; z: number }[] = [];
    const force = createForce({
      add: () => null,
      clear: () => true,
      wet: () => false,
      barred,
      way: () => [{ x: 0, z: 0 }, player],
      random: () => 0.9,
    });
    const officer = {
      ...{ x: 70, z: 5 },
      down: () => false,
      walkTo: (x: number, z: number) => void to.push({ x, z }),
    } as unknown as Officer;
    force.follow([officer], { ...frame(3), player, lastKnown: player, centre: player });
    return to[0]!;
  };
  // The first officer comes from +x, 0.9 m beside the player: inside the wall here.
  expect(run(x => x > 100.5)).toEqual(player);
  // Behind a thin fence, though not in it.
  expect(run(x => x > 100.3 && x < 100.6)).toEqual(player);
  expect(run(() => false).x).toBeCloseTo(100.9);
});

test('something on the crossroads itself does not hold the officer up', () => {
  // A car on it: nobody gets nearer than 1.5 m, and that is near enough to go on.
  const car = wall((x, z) => Math.hypot(x, z) < 1.5 || (z > 9 && z < 11 && x < 115));
  const run = chase({ x: -8, z: 0 }, car);
  for (let i = 0; i < 40; i++) run.step();
  expect(run.to.at(-1)).toEqual({ x: 60, z: 0 });
});
