import { expect, test } from 'bun:test';
import { parseParams } from '../../src/app/params';
import {
  fitPoltavaExit,
  POLTAVA_EXIT_SEAM_Z,
  POLTAVA_EXIT_START,
  SURVEY_FLIGHT_RADIUS_TILES,
  surveyLandCutout,
} from '../../src/app/poltava-exit';
import { LAND_CUTOUT_LIMIT } from '../../src/render/city/horizon/land-shaders';

test('the horizon has room for every tile in the aerial window', () => {
  expect(LAND_CUTOUT_LIMIT).toBeGreaterThanOrEqual((2 * SURVEY_FLIGHT_RADIUS_TILES + 1) ** 2);
});

test('the pilot is opt-in for driving and starts facing the exit', () => {
  expect(parseParams('?route=poltava', '/drive').poltavaExit).toBe(true);
  expect(parseParams('?route=poltava', '/fly').poltavaExit).toBeUndefined();
  expect(parseParams('', '/drive').poltavaExit).toBeUndefined();
  expect(POLTAVA_EXIT_START.z).toBeLessThan(POLTAVA_EXIT_SEAM_Z);
  expect(-Math.cos(POLTAVA_EXIT_START.yaw)).toBeGreaterThan(0);
});

test('the joined road clips to the city edge and matches the city height there', () => {
  const localEdge = POLTAVA_EXIT_SEAM_Z - 15000;
  const road = fitPoltavaExit(5, [0, 115.775, 630, 10, 115.775, 660, 0, 115.775, 660], 15000);
  const vertices = Array.from({ length: road.length / 3 }, (_, i) => road.slice(i * 3, i * 3 + 3));
  expect(vertices).toHaveLength(6);
  expect(vertices.every(([, , z]) => z! >= localEdge)).toBe(true);
  const edge = vertices.filter(([, , z]) => z === localEdge);
  expect(edge.length).toBeGreaterThan(0);
  for (const [, y] of edge) expect(y).toBeCloseTo(23.399, 3);
});

test('the outer road uses the common datum beyond the transition', () => {
  expect(fitPoltavaExit(5, [0, 120, 100, 10, 120, 100, 0, 120, 110], 16000)).toEqual([
    0, 26.667, 100, 10, 26.667, 100, 0, 26.667, 110,
  ]);
});

test('the reported N-12 location is in a far-land cutout without cutting the city side', () => {
  expect(surveyLandCutout(-10000, 16000)).toEqual([-10000, 16000, -9000, 17000]);
  const [x0, z0, x1, z1] = surveyLandCutout(-10000, 16000);
  expect(-9488.38 >= x0 && -9488.38 <= x1 && 16186.44 >= z0 && 16186.44 <= z1).toBe(true);
  expect(surveyLandCutout(-10000, 15000)).toEqual([-10000, POLTAVA_EXIT_SEAM_Z, -9000, 16000]);
});
