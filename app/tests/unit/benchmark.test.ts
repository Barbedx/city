import { describe, expect, test } from 'bun:test';
import { isBenchmarkPage, parseParams } from '../../src/app/params';
import { COURSE, cityShot, track } from '../../src/benchmark/course';
import { summarise } from '../../src/benchmark/metrics';
import {
  armourMetres,
  flight,
  heroMetres,
  passAtS,
  patrolMetres,
  pursuitShot,
} from '../../src/benchmark/pursuit';

describe('city benchmark', () => {
  test('only the dedicated page invokes the director; graphics are explicit, weather is scripted', () => {
    const search = '?scene=chase&time=day&weather=fog&touch=1&gov=1&frozen=1&quality=low';
    expect(isBenchmarkPage('/benchmark/')).toBe(true);
    expect(parseParams(search, '/benchmark/')).toMatchObject({
      mode: 'fly',
      benchmark: 'chase',
      time: 'dusk',
      season: 'summer',
      weather: 'clear',
      quality: 'low',
      governor: false,
      frozen: false,
      touch: 'off',
      startInCar: false,
    });
    expect(parseParams('', '/benchmark', { quality: 'high' }).quality).toBeNull();
    expect(parseParams('?scene=unknown', '/benchmark').benchmark).toBe('full');
    for (const page of ['/drive', '/fly', '/build', '/benchmarking']) {
      expect(isBenchmarkPage(page)).toBe(false);
      expect(parseParams(search, page).benchmark).toBeUndefined();
    }
  });
  test('average is time weighted; stalls remain in the slowest one percent', () => {
    const input = [...Array(198).fill(10), 100, 200, 0, -1, NaN, Infinity];
    const result = summarise(input);
    expect(result).toMatchObject({ frames: 200, ms: 2280, stalls: 2, stallMs: 300, worst: 200 });
    expect(result.low).toBeCloseTo(1000 / 150);
    expect(result.fps).toBeCloseTo(200000 / 2280);
    expect(input[0]).toBe(10);
    expect(summarise([]).fps).toBe(0);
  });
  test('all cameras have valid poses; shots stay clear of both aircraft across cuts', () => {
    const floor = () => 100;
    expect(COURSE.reduce((sum, [, , seconds]) => sum + seconds, 0)).toBe(91);
    let clearance = Infinity;
    for (const [id, , seconds] of COURSE) {
      for (let n = 0; n <= seconds * 30; n++) {
        const t = n / 30;
        const shot = id === 'chase' ? pursuitShot(t, floor) : cityShot(id, t, floor);
        if (!Object.values(shot).every(Number.isFinite) || shot.fov <= 0 || shot.y <= 100)
          throw Error(`${id}@${t}`);
        if (id !== 'chase') continue;
        for (const i of [0, 1]) {
          const f = flight(t, i);
          const p = track(f.m, f.lane);
          clearance = Math.min(
            clearance,
            Math.hypot(shot.x - p.x, shot.y - 100 - f.height, shot.z - p.z),
          );
        }
      }
    }
    expect(clearance).toBeGreaterThan(9);
  });
  test('the four passes coincide with their close-ups; the inspection van fits between patrols', () => {
    for (const [i, t] of passAtS.entries()) expect(armourMetres(t, i)).toBe(heroMetres(t));
    for (let n = 0; n <= 34 * 10; n++) {
      const t = n / 10,
        van = heroMetres(t) - 17;
      expect(patrolMetres(t, 0) - van).toBeGreaterThan(5);
      expect(van - patrolMetres(t, 1)).toBeGreaterThan(5);
    }
  });
});
