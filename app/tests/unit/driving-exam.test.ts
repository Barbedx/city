import { describe, expect, test } from 'bun:test';
import {
  createExam,
  examMark,
  FAULTS,
  LEGS,
  LIGHTS,
  PASS_MARK,
  verdict,
  type ExamNews,
  type Mistake,
} from '../../src/game/driving-exam';
import { QUESTIONS } from '../../src/game/exam-questions';
import { createSignalWatch, type Nose, type SignalNews } from '../../src/game/signal-watch';
import { createRoadRules, type Gate, type RoadRules } from '../../src/traffic/road-rules';
import { signalColor, SIGNAL_CYCLE_S } from '../../src/traffic/signal-phase';

/** A crossroads with a zebra on the southern arm and none on the northern one. */
const rules: RoadRules = createRoadRules(
  [
    [
      'secondary',
      [
        [-400, 0],
        [400, 0],
      ],
    ],
    [
      'residential',
      [
        [0, -400],
        [0, 400],
      ],
    ],
  ],
  () => 0,
  { zebras: [[0, 11]], signals: [[0, 0]] },
  [],
);
const gateTo = (hz: number): Gate =>
  rules.gates.find(gate => gate.kind === 'stop' && Math.abs(gate.hz - hz) < 0.01)!;
const north = gateTo(-1);
const south = gateTo(1);
const colorAt = (gate: Gate, t: number) => signalColor(t, gate.signal!.offsetS, gate.signal!.axis);
const DT = 1 / 60;

/** Drives towards `gate` from `from` m before it; `pedal` gives the speed for the next step. */
function drive(
  gate: Gate,
  startS: number,
  from: number,
  speed: number,
  pedal: (along: number, speed: number, t: number) => number,
  { dt = DT, side = 1.5, seconds = 90, onStep = (_: number) => {} } = {},
) {
  const watch = createSignalWatch(rules);
  const yaw = Math.atan2(-gate.hx, -gate.hz);
  const news: SignalNews['kind'][] = [];
  let along = -from;
  let v = speed;
  for (let t = startS; t < startS + seconds && along < 30; t += dt) {
    const nose = {
      x: gate.x + gate.hx * along - gate.hz * side,
      z: gate.z + gate.hz * along + gate.hx * side,
      yaw,
      speed: v,
    };
    onStep(t);
    news.push(...watch.update(nose, t).map(item => item.kind));
    v = pedal(along, v, t);
    along += v * dt;
  }
  return news;
}

describe('a traffic light', () => {
  test('is never held against a driver who obeys it', () => {
    let runs = 0;
    for (const gate of [north, south])
      for (const kmh of [8, 20, 35, 50, 59])
        for (let start = 0; start < SIGNAL_CYCLE_S; start += 0.93) {
          const dt = [1 / 144, 1 / 60, 1 / 12][runs % 3]!;
          const cruise = kmh / 3.6;
          // Decides once, as amber or red comes: stop 1 m before the line at 3 m/s², if that is
          // enough, and stay until green.
          let stopping = false;
          const news = drive(
            gate,
            start,
            70,
            cruise,
            (along, v, t) => {
              const room = -along - 1;
              if (colorAt(gate, t) === 'green') stopping = false;
              else if (room > 0 && v * v < 2 * 3 * room) stopping = true;
              if (!stopping) return Math.min(cruise, v + 2 * dt);
              return Math.min(v, Math.sqrt(2 * 3 * Math.max(0, room - v * dt)));
            },
            { dt },
          );
          expect(news).toEqual(['passed']);
          runs++;
        }
    expect(runs).toBeGreaterThan(400);
  }, 30_000);

  test('says red to everybody who enters well inside red, at any speed and frame rate', () => {
    for (const gate of [north, south])
      for (const speed of [2, 8, 14, 25])
        for (const dt of [1 / 144, 1 / 60, 1 / 12])
          for (let t = 0; t < SIGNAL_CYCLE_S; t += 0.5) {
            // Red from the line until the junction and a second on both sides.
            const until = t + 8 / speed;
            const red = [t - 1, t, (t + until) / 2, until + 1].every(
              at => colorAt(gate, at) === 'red',
            );
            if (!red) continue;
            const news = drive(gate, t - 40 / speed, 40, speed, () => speed, { dt });
            expect(news).toEqual(['red', 'passed']);
          }
  });

  test('forgives the lamp that changes under the nose', () => {
    // The first half second of red, and the last moment before green.
    for (let t = 0; t < SIGNAL_CYCLE_S; t += 0.05) {
      const turnsRed = colorAt(north, t) === 'red' && colorAt(north, t - 0.45) !== 'red';
      const turnsGreen = colorAt(north, t) === 'red' && colorAt(north, t + 0.25) === 'green';
      if (!turnsRed && !turnsGreen) continue;
      const news = drive(north, t - 4, 40, 10, () => 10);
      expect(news).not.toContain('red');
    }
  });

  const amber = (): number => {
    let t = 0;
    while (!(colorAt(north, t) === 'amber' && colorAt(north, t - 0.02) === 'green')) t += 0.01;
    return t;
  };

  test('says amber only to a driver who had room to stop calmly', () => {
    // 50 km/h: 10 m before the line there is no way to stop, from 62 m there is.
    expect(drive(north, amber() - 1, 10 + 13.9, 13.9, () => 13.9)).toEqual(['passed']);
    // 25 m at 36 km/h: braking would be hard, 8.11 lets the driver go on.
    expect(drive(north, amber() - 1, 25 + 10, 10, () => 10)).toEqual(['passed']);
    // 12 m at 18 km/h: plenty of room, and the driver goes on through amber.
    expect(drive(north, amber() - 1, 12 + 5, 5, () => 5)).toEqual(['amber', 'passed']);
  });

  const redBegins = (gate: Gate): number => {
    let t = 0;
    while (!(colorAt(gate, t) === 'red' && colorAt(gate, t - 0.02) !== 'red')) t += 0.01;
    return t;
  };

  test('stopping on the zebra is a small mistake and waiting there for green no red', () => {
    const waitAt = (stop: number) => (along: number, _: number, t: number) =>
      along < stop ? 3 : colorAt(north, t) === 'green' ? 5 : 0;
    const start = redBegins(north) - 5;
    expect(drive(north, start, 20, 3, waitAt(3.5))).toEqual(['zebra', 'passed']);
    // A nose just over the line, which nobody has painted, is nothing.
    expect(drive(north, start, 20, 3, waitAt(1))).toEqual(['passed']);
    // No zebra on the other arm: there is none to stand on.
    const other = (along: number, _: number, t: number) =>
      along < 3.5 ? 3 : colorAt(south, t) === 'green' ? 5 : 0;
    expect(drive(south, redBegins(south) - 5, 20, 3, other)).toEqual(['passed']);
  });

  test('crossed on green lets the car finish on red', () => {
    let t = redBegins(north);
    // Over the line in green, stuck at 2 m until red, then on.
    const news = drive(north, t - 9, 10, 4, (along, _, now) =>
      along < 2 ? 4 : now < t + 3 ? 0 : 4,
    );
    expect(news).toEqual(['passed']);
  });

  test('is not for the oncoming, the reversing, those beside the road and those pushed', () => {
    const start = redBegins(north) + 2;
    const straight = () => 5;
    expect(drive(north, start, 20, 5, straight, { side: 9 })).toEqual(['passed']);
    const watch = createSignalWatch(rules);
    // Leaves the junction to the south while the light behind it is red.
    for (let i = 0; i < 300; i++) {
      const nose = { x: -1.5, z: north.z - 10 + i * 0.1, yaw: Math.PI, speed: 6 };
      expect(watch.update(nose, start + i * DT).some(n => n.kind === 'red')).toBe(false);
    }
    // Rolls back over the line, nose to the south.
    const back = createSignalWatch(rules);
    for (let i = 0; i < 300; i++) {
      const nose = { x: -1.5, z: north.z + 10 - i * 0.1, yaw: Math.PI, speed: -6 };
      expect(back.update(nose, start + i * DT).filter(n => n.kind !== 'passed')).toEqual([]);
    }
    const hit = createSignalWatch(rules);
    const news: string[] = [];
    for (let i = 0; i < 300; i++) {
      const t = start + i * DT;
      if (i === 60) hit.pushed(t);
      const nose = { x: 1.5, z: north.z + 10 - i * 0.1, yaw: 0, speed: 6 };
      news.push(...hit.update(nose, t).map(n => n.kind));
    }
    expect(news).toEqual([]);
  });

  test('a left turn that cuts the corner is judged like any other', () => {
    const turn = (start: number) => {
      const watch = createSignalWatch(rules);
      const news: string[] = [];
      let [x, z, yaw] = [1.5, north.z + 25, 0];
      for (let i = 0; i < 600; i++) {
        if (z < north.z + 4) yaw = Math.min(Math.PI / 2, yaw + (6 / 9) * DT);
        x -= Math.sin(yaw) * 6 * DT;
        z -= Math.cos(yaw) * 6 * DT;
        news.push(...watch.update({ x, z, yaw, speed: 6 }, start + i * DT).map(n => n.kind));
      }
      return news;
    };
    const red = redBegins(north);
    expect(turn(red - 2)).toEqual(['red', 'passed']);
    let green = red;
    while (colorAt(north, green) !== 'green') green += 0.1;
    expect(turn(green)).toEqual(['passed']);
  });

  test('a jump over the map crosses nothing', () => {
    const watch = createSignalWatch(rules);
    const t = redBegins(north) + 2;
    const at = (along: number): Nose => ({ x: 1.5, z: north.z - along, yaw: 0, speed: 5 });
    expect(watch.update(at(-8), t)).toEqual([]);
    expect(watch.update(at(12), t + DT)).toEqual([]);
    expect(watch.update(at(13), t + 2 * DT)).toEqual([]);
  });
});

/** An exam in a town without lights, so that only the way counts. */
const quiet = { forNear: () => {}, gates: [], zebras: [] };
const still = (x: number, z: number, kmh = 0): Nose => ({ x, z, yaw: 0, speed: kmh / 3.6 });
const kinds = (news: readonly ExamNews[]) =>
  news.map(item => (item.kind === 'mistake' ? item.mistake : item.kind));

describe('the exam', () => {
  test('leads from the first question to the end', () => {
    const exam = createExam(quiet);
    expect(kinds(exam.update(DT, still(0, 0, 90), 0))).toEqual([]);
    expect(kinds(exam.answered(true))).toEqual(['leg']);
    exam.update(DT, still(0, 0), 0);
    const asked: string[] = [];
    for (let i = 0; i < LEGS.length; i++) {
      expect(exam.leg()).toBe(LEGS[i]!);
      const { x, z, ask } = LEGS[i]!;
      const news = exam.update(DT, still(x, z), i);
      if (ask && ask !== 'finish') {
        expect(news).toEqual([{ kind: 'ask', place: ask }]);
        asked.push(ask);
        expect(kinds(exam.answered(true))).toEqual(['leg']);
        expect(exam.answered(false)).toEqual([]);
      } else expect(kinds(news)).toEqual([i === LEGS.length - 1 ? 'done' : 'leg']);
    }
    expect(asked).toEqual(['ring', 'left', 'last']);
    expect(exam.lights()).toBe(LIGHTS);
    // The jumps of this test are no detours round the lights.
    expect(exam.mistakes).toEqual([]);
  });

  test('a wrong answer and a stop driven past cost one mark each', () => {
    const exam = createExam(quiet);
    expect(kinds(exam.answered(false))).toEqual(['answer', 'leg']);
    exam.update(DT, still(0, 0), 0);
    exam.update(DT, still(LEGS[0]!.x, LEGS[0]!.z, 30), 0);
    const { x, z } = LEGS[1]!;
    const past: string[] = [];
    for (let i = -60; i < 60; i++) past.push(...kinds(exam.update(DT, still(x + i, z, 30), 0)));
    expect(past).toEqual(['missed', 'leg']);
    expect(examMark(exam.mistakes)).toBe(10);
  });

  test('driving round a light is noticed', () => {
    const exam = createExam(quiet);
    exam.answered(true);
    const { x, z } = LEGS[0]!;
    const news: string[] = [];
    for (let i = 60; i >= 0; i--) news.push(...kinds(exam.update(DT, still(x, z + i, 30), 0)));
    expect(news).toEqual(['bypass', 'leg']);
  });

  test('speed: a word above 50, a mistake above 60 that lasts, once each time', () => {
    const exam = createExam(quiet);
    exam.answered(true);
    const at = (kmh: number, seconds: number) => {
      const news: string[] = [];
      for (let t = 0; t < seconds; t += 0.1)
        news.push(...kinds(exam.update(0.1, still(0, 0, kmh), 0)));
      return news;
    };
    expect(at(50, 9)).toEqual([]);
    expect(at(52, 9)).toEqual([]);
    expect(at(58, 9)).toEqual(['slow']);
    expect(at(65, 0.5)).toEqual([]);
    expect(at(65, 9)).toEqual(['speed']);
    expect(at(40, 1)).toEqual([]);
    expect(at(80, 3)).toEqual(['slow', 'speed']);
  });

  test('a crash counts once, and not for a car that stood', () => {
    const exam = createExam(quiet);
    exam.answered(true);
    exam.update(DT, still(0, 0), 0);
    expect(exam.crash(9, 1)).toEqual([]);
    exam.update(DT, still(0, 0, 30), 2);
    expect(exam.crash(1.2, 2)).toEqual([]);
    expect(kinds(exam.crash(5, 3))).toEqual(['crash']);
    expect(exam.crash(5, 4)).toEqual([]);
  });

  test('the roundabout goes anticlockwise', () => {
    const round = (way: 1 | -1) => {
      const exam = createExam(quiet);
      exam.answered(true);
      const news: string[] = [];
      for (let a = 0; a < 4; a += 0.02) {
        const x = 552.7 + 27 * Math.cos(a * way);
        const z = 338.9 + 27 * Math.sin(a * way);
        news.push(...kinds(exam.update(DT, still(x, z, 25), 0)));
      }
      return news;
    };
    // z grows to the south: a growing angle is clockwise on the map.
    expect(round(-1)).toEqual([]);
    expect(round(1)).toEqual(['ring']);
  });

  test('marks run from 1 to 12, and a red light alone fails', () => {
    expect(examMark([])).toBe(12);
    expect(examMark(['red'])).toBeLessThan(PASS_MARK);
    expect(examMark(['amber', 'speed', 'answer'])).toBe(PASS_MARK);
    expect(examMark(Array<Mistake>(9).fill('red'))).toBe(1);
    for (let mark = 1; mark <= 12; mark++)
      expect(/^(Ще не складено)/.test(verdict(mark))).toBe(mark < PASS_MARK);
  });

  test('every rule of the road names its point, every question has different answers', () => {
    for (const kind of ['red', 'amber', 'zebra', 'speed', 'crash'] as const)
      expect(FAULTS[kind].why).toMatch(/\(\d+\.\d+(\.\d+)?(, \d+\.\d+)*\)/);
    for (const { options, why } of Object.values(QUESTIONS).flat()) {
      expect(new Set(options).size).toBe(3);
      expect(why).toMatch(/\d+\.\d+/);
    }
  });
});
