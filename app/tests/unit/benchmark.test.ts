import { describe, expect, test } from 'bun:test';
import { isBenchmarkPage, parseParams } from '../../src/app/params';
import { COURSE, cityShot } from '../../src/benchmark/course';
import { summarise } from '../../src/benchmark/metrics';
import {
  armourMetres,
  flight,
  followPose,
  heroMetres,
  passAtS,
  patrolMetres,
  heroPose,
  route,
  drift,
  vanMetres,
  patrolPose,
  IMPACT_S,
  GATE_M,
  heroLane,
} from '../../src/benchmark/stunts';
import { pursuitShot } from '../../src/benchmark/pursuit';
import { sirenHz } from '../../src/benchmark/sound';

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
          clearance = Math.min(
            clearance,
            Math.hypot(shot.x - f.x, shot.y - 100 - f.height, shot.z - f.z),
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
        van = vanMetres(t);
      if (t < IMPACT_S) expect(patrolMetres(t, 0) - van).toBeGreaterThan(5);
      expect(van - patrolMetres(t, 1)).toBeGreaterThan(5);
    }
  });

  test('opposite slides turn the nose across the velocity and countersteer on exit', () => {
    for (const [time, corner, sign] of [
      [7.5, 0, 1],
      [14.5, 140, -1],
    ] as const) {
      expect(heroMetres(time)).toBeCloseTo(corner);
      expect(drift(time) * sign).toBeGreaterThan(0.44);
      expect(heroPose(time).steer * sign).toBeLessThan(-0.3);
      expect((route(corner + 20, 0).yaw - route(corner - 20, 0).yaw) * sign).toBeGreaterThan(0.9);
    }
  });
  test('sedan clears both edges of the gate but the lead patrol strikes and stays behind', () => {
    for (let frame = 2400; frame < 2600; frame++) {
      const t = frame / 100;
      if (Math.abs(heroMetres(t) - GATE_M) < 2.6) {
        expect(heroLane(t) - 1).toBeGreaterThan(-0.12);
        expect(heroLane(t) + 1).toBeLessThan(2.64);
      }
    }
    const impact = patrolPose(IMPACT_S, 0),
      gate = route(GATE_M, 2.64);
    expect(Math.hypot(impact.x - gate.x, impact.z - gate.z)).toBeLessThan(2.2);
    expect(patrolPose(30, 0)).toEqual(patrolPose(34, 0));
    expect(Math.abs(patrolPose(30, 0).yaw - impact.yaw)).toBeGreaterThan(Math.PI);
    expect(patrolMetres(30, 1)).toBeGreaterThan(patrolMetres(30, 0));
  });
  test('the van waits for the last tank to clear before swerving around the wreck', () => {
    for (let frame = 2600; frame <= 2800; frame++) {
      const t = frame / 100,
        m = vanMetres(t);
      const tank = armourMetres(t, 3);
      if (Math.abs(tank - m) > 6.2) continue;
      const centre = route(m, 0),
        van = followPose(m);
      const lane =
        (van.x - centre.x) * Math.cos(centre.yaw) - (van.z - centre.z) * Math.sin(centre.yaw);
      const rear = lane - 1 - 2.47 * Math.abs(Math.sin(centre.yaw - van.yaw));
      expect(rear).toBeGreaterThan(-1.82 + 1.7);
    }
  });
  test('siren changes cadence continuously, with independent patrol frequencies', () => {
    for (const t of [12, 18]) expect(sirenHz(t - 0.0001, false)).toBeCloseTo(sirenHz(t, false));
    expect(sirenHz(1, true)).not.toBeCloseTo(sirenHz(1, false));
  });
});
