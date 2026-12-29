import { describe, expect, test } from 'bun:test';
import { routeBetween, type Point, type RoadRow } from '../../src/police/route';

const p = (x: number, z = 0) => ({ x, z });
const road = (...points: Point[]): RoadRow => ['residential', points.map(({ x, z }) => [x, z])];

describe('road routing', () => {
  test('uses the nearest reachable point even if only other components are nearby', () => {
    const roads = [road(p(-800), p(-500)), road(p(0), p(40))];
    const checks: Point[] = [];
    expect(
      routeBetween(roads, p(-1800), p(35), ({ x, z }) => {
        checks.push({ x, z });
        return true;
      }),
    ).toEqual([p(-800), p(-500)]);
    expect(checks).toEqual([]);
    expect(routeBetween([], p(0), p(1))).toBeNull();
  });

  test('keeps input order for ties including one beyond the local search radius', () => {
    const roads = [road(p(-240), p(240))];
    expect(routeBetween(roads, p(0), p(240))).toEqual([p(-240), p(240)]);
    expect(routeBetween(roads, p(240), p(0))).toEqual([p(240), p(-240)]);
  });

  test('tries only reachable exits in distance order through the inclusive 90 m limit', () => {
    const roads = [road(p(-91), p(-90), p(-5), p(5), p(95)), road(p(1), p(2))];
    const tried: number[] = [];
    const way = routeBetween(roads, p(95), p(0), end => {
      tried.push(end.x);
      return end.x < -5;
    });
    expect(tried).toEqual([-5, 5, -90]);
    expect(way).toEqual([p(95), p(5), p(-5), p(-90)]);
  });

  test('stops trying exits after 30 and falls back to the nearest reachable point', () => {
    const roads = [road(...Array.from({ length: 36 }, (_, i) => p(i)))];
    let calls = 0;
    const way = routeBetween(roads, p(35), p(0), () => ++calls > 30);
    expect(calls).toBe(30);
    expect(way?.at(-1)).toEqual(p(0));
  });

  test('settles the shortest path and clears all pending branches between searches', () => {
    const a = p(0),
      b = p(1, 3),
      c = p(6),
      d = p(10);
    const roads = [road(a, b, d), road(a, c, d)];
    expect(routeBetween(roads, a, b)).toEqual([a, b]);
    expect(routeBetween(roads, a, d)).toEqual([a, c, d]);
    expect(routeBetween(roads, d, a)).toEqual([d, c, a]);
    expect(routeBetween(roads, a, a)).toEqual([a]);
  });
});
