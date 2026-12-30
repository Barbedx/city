import { expect, test } from 'bun:test';
import {
  ATTEMPTS,
  ballOf,
  GREEN,
  inTarget,
  MOST_POINTS,
  powerAfter,
  resultOf,
  RIGHT_POWER,
  speedOf,
} from '../../src/game/five-shots';
import {
  BALL_M,
  createShot,
  findGoal,
  goalOfRow,
  launch,
  toWorld,
  type Shot,
  type Spot,
} from '../../src/game/goal-shot';

/** The rows of the two goals of «Нафтовик» in drive.json of the map 12a8ec05. */
const ROW = [192.51, 1486.68, 191.81, 1488.23, 186.33, 1485.74, 187.03, 1484.19, 27.71, 30.15];
const STAND = [134.52, 1491.24, 190.29, 1369.47, 170.74, 1360.52, 114.97, 1482.29, 27.99, 40.89];
const WIDTH = 6.02;

const fly = (shot: Shot, fps = 60, seconds = 7): Shot => {
  for (let i = 0; i < seconds * fps; i++) shot.update(1 / fps);
  return shot;
};
const kick = (from: Spot, aim: Spot, power = RIGHT_POWER) =>
  createShot(WIDTH, from, launch(from, aim, speedOf(power), speedOf(RIGHT_POWER)));
const PENALTY = ballOf(ATTEMPTS[0]!);
const point = (across: number, up: number, along = 0): Spot => ({ along, across, up });

test('the goal is read from the row of the map, facing the pitch', () => {
  const goal = findGoal([STAND, ROW], 189.4, 1486.2)!;
  expect(goal).toEqual(goalOfRow(ROW));
  expect(goal.width).toBeCloseTo(6.02, 1);
  // The middle of the pitch is in front of it, 39.5 m away.
  const middle = toWorld(goal, point(0, 0, -39.5));
  expect(Math.hypot(middle.x - 206.1, middle.z - 1449.5)).toBeLessThan(0.3);
  // To the right of somebody who faces the goal.
  const right = toWorld(goal, point(3, 0));
  expect((right.x - goal.x) * -goal.oz + (right.z - goal.z) * goal.ox).toBeCloseTo(3);
  expect(findGoal([STAND], 189.4, 1486.2)).toBeNull();
});

test('a kick on the green goes where the player looks, from every place', () => {
  for (const attempt of ATTEMPTS) {
    const from = ballOf(attempt);
    for (const { left, right, low, high } of attempt.targets(WIDTH)) {
      const aim = point((left + right) / 2, (low + high) / 2);
      for (const power of [GREEN[0], RIGHT_POWER, GREEN[1]]) {
        const shot = fly(kick(from, aim, power));
        if (power === RIGHT_POWER) {
          expect(shot.crossing!.across).toBeCloseTo(aim.across, 1);
          expect(shot.crossing!.up).toBeCloseTo(aim.up, 1);
          expect(shot.ending).toBe('goal');
          expect(inTarget(attempt.targets(WIDTH), shot.crossing)).toBe(true);
        }
      }
    }
  }
});

test('a goal needs the whole ball past the whole line', () => {
  // Rolls slowly over the line and stops: 1.6 m/s² takes v²/3.2 m.
  const roll = (metres: number) => {
    const from = point(0, BALL_M, -1);
    const speed = { along: Math.sqrt(3.2 * metres), across: 0, up: 0 };
    return fly(createShot(WIDTH, from, speed), 60, 3);
  };
  const on = roll(1.19);
  expect(on.at.along).toBeGreaterThan(0.1);
  expect(on.at.along).toBeLessThan(0.12 + BALL_M);
  expect(on.ending).toBe('short');
  const past = roll(1.35);
  expect(past.at.along).toBeGreaterThan(0.12 + BALL_M);
  expect(past.ending).toBe('goal');
});

test('the inner side of a post sends the ball in, the front of it sends it back', () => {
  const endings = new Map<string, number>();
  for (let across = 2.7; across < 3.4; across += 0.005) {
    const shot = fly(kick(PENALTY, point(across, 1)));
    const key = `${shot.ending}${shot.knocks ? ' off the post' : ''}`;
    endings.set(key, (endings.get(key) ?? 0) + 1);
    // Whatever happened, a scored ball lies in the net and no other one does.
    const inside = shot.at.along > 0.2 && Math.abs(shot.at.across) < 3.01 && shot.at.up < 2.44;
    expect(inside).toBe(shot.ending === 'goal');
  }
  expect([...endings.keys()].sort()).toEqual(['goal', 'goal off the post', 'wide', 'wood off the post']); // prettier-ignore
});

test('the bar, the roof and the sides of the net give no goal from outside', () => {
  const bar = fly(kick(PENALTY, point(0, 2.42)));
  expect(bar.knocks).toBeGreaterThan(0);
  expect(['wood', 'goal']).toContain(bar.ending!);
  const roof = fly(createShot(WIDTH, point(0, 4, 0.9), { along: 0, across: 0, up: 0 }));
  expect(roof.ending).not.toBe('goal');
  expect(roof.at.up).toBeGreaterThan(2.4);
  const side = fly(createShot(WIDTH, point(6, 1, 0.8), { along: 0, across: -15, up: 1 }));
  expect(side.ending).not.toBe('goal');
  expect(side.at.across).toBeGreaterThan(3);
  const behind = fly(createShot(WIDTH, point(0, 1, 5), { along: -15, across: 0, up: 1 }));
  expect(behind.ending).not.toBe('goal');
  expect(behind.at.along).toBeGreaterThan(1.6);
});

test('the same kick ends the same at 20 and 60 frames a second and with uneven frames', () => {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 300; i++) {
    const from = ballOf(ATTEMPTS[i % 5]!);
    const aim = point((random() - 0.5) * 7, random() * 3);
    const power = random();
    const [a, b, c] = [kick(from, aim, power), kick(from, aim, power), kick(from, aim, power)];
    fly(a, 60);
    fly(b, 20);
    for (let t = 0; t < 7;) {
      const dt = Math.min(0.1, 0.004 + random() * 0.08, 7 - t);
      c.update(dt);
      t += dt + 1e-12;
    }
    for (const other of [b, c]) {
      expect(other.ending).toBe(a.ending);
      expect(other.crossing).toEqual(a.crossing);
      expect(other.knocks).toBe(a.knocks);
    }
  }
});

test('the strength runs up and down, and the results speak of the miss', () => {
  expect(powerAfter(0)).toBe(0);
  expect(powerAfter(0.66)).toBeCloseTo(0.6);
  expect(powerAfter(1.1)).toBeCloseTo(1);
  expect(powerAfter(2.2)).toBeCloseTo(0);
  const all = ATTEMPTS.map(attempt => {
    const [{ left, right, low, high }] = attempt.targets(WIDTH) as [never];
    const shot = fly(kick(ballOf(attempt), point((left + right) / 2, (low + high) / 2)));
    return resultOf(shot.ending!, shot, attempt.targets(WIDTH)).points;
  });
  expect(all.reduce((sum, points) => sum + points, 0)).toBe(MOST_POINTS);
  expect(MOST_POINTS).toBe(15);

  const text = (aim: Spot, power?: number) => {
    const shot = fly(kick(PENALTY, aim, power));
    return resultOf(shot.ending!, shot, ATTEMPTS[0]!.targets(WIDTH));
  };
  // The top of the ball at 2.57 m, the bar at 2.38 m.
  expect(text(point(0, 2.87))).toEqual({ points: 0, text: 'Вище на 60 см' });
  expect(text(point(-4, 1)).text).toBe('Лівіше на 1,2 м');
  expect(text(point(4, 1)).text).toBe('Правіше на 1,2 м');
  expect(text(point(-2, 0.4))).toEqual({ points: 1, text: 'Гол! +1' });
  expect(text(point(2.3, 0.4)).points).toBe(3);
});
