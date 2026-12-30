import { expect, test } from 'bun:test';
import { parseParams } from '../../src/app/params';
import { surveyPackages } from '../../src/app/survey-catalog';
import {
  fitSurveyTile,
  surveyNear,
  SURVEY_FLIGHT_RADIUS_TILES,
  surveyLandCutout,
} from '../../src/app/survey-stream';

const poltava = surveyPackages.poltava!;
const sumy = surveyPackages.sumy!;
import { LAND_CUTOUT_LIMIT } from '../../src/render/city/horizon/land-shaders';

test('the horizon has room for every tile in the aerial window', () => {
  expect(LAND_CUTOUT_LIMIT).toBeGreaterThanOrEqual((2 * SURVEY_FLIGHT_RADIUS_TILES + 1) ** 2);
});

test('driving can start at either exit, and ordinary play selects the route by position', () => {
  for (const id of ['poltava', 'sumy']) {
    expect(parseParams(`?route=${id}`, '/drive').surveyRoute).toBe(id);
    expect(parseParams(`?route=${id}`, '/fly').surveyRoute).toBeUndefined();
    const pack = surveyPackages[id]!;
    expect(surveyNear(pack.start.x, pack.start.z)).toBe(id);
    expect(Math.sign(-Math.cos(pack.start.yaw))).toBe(pack.seam.outward);
  }
  expect(parseParams('?route=constructor', '/drive').surveyRoute).toBeUndefined();
  expect(surveyNear(0, 0)).toBeUndefined();
});

test('the joined road clips to the city edge and matches the city height there', () => {
  const localEdge = poltava.seam.edge - 15000;
  const road = fitSurveyTile(
    poltava,
    5,
    [0, 115.775, 630, 10, 115.775, 660, 0, 115.775, 660],
    -10000,
    15000,
  );
  const vertices = Array.from({ length: road.length / 3 }, (_, i) => road.slice(i * 3, i * 3 + 3));
  expect(vertices).toHaveLength(6);
  expect(vertices.every(([, , z]) => z! >= localEdge)).toBe(true);
  const edge = vertices.filter(([, , z]) => z === localEdge);
  expect(edge.length).toBeGreaterThan(0);
  // Away from the joined road the seam takes the road shift of the package.
  for (const [, y] of edge) expect(y).toBeCloseTo(115.775 + poltava.seam.roadShift, 3);
});

test('the outer road uses the common datum beyond the transition', () => {
  const y = 120 + poltava.datumShift;
  const road = fitSurveyTile(poltava, 5, [0, 120, 100, 10, 120, 100, 0, 120, 110], -10000, 16000);
  [0, y, 100, 10, y, 100, 0, y, 110].forEach((v, i) => expect(road[i]).toBeCloseTo(v, 6));
});

test('the reported N-12 location is in a far-land cutout without cutting the city side', () => {
  expect(surveyLandCutout(poltava, -10000, 16000)).toEqual([-10000, 16000, -9000, 17000]);
  const [x0, z0, x1, z1] = surveyLandCutout(poltava, -10000, 16000);
  expect(-9488.38 >= x0 && -9488.38 <= x1 && 16186.44 >= z0 && 16186.44 <= z1).toBe(true);
  expect(surveyLandCutout(poltava, -10000, 15000)).toEqual([
    -10000,
    poltava.seam.edge,
    -9000,
    16000,
  ]);
});

test('the northern road clips at the reverse edge and matches the Okhtyrka deck', () => {
  const vertices = fitSurveyTile(
    sumy,
    5,
    [840, 156.873, 350, 860, 156.873, 350, 850, 156.873, 375],
    4000,
    -16000,
  );
  expect(vertices.filter((_, i) => i % 3 === 2).every(z => z <= 360)).toBe(true);
  const edgeHeights = vertices.filter((_, i) => i % 3 === 1 && vertices[i + 1] === 360);
  expect(edgeHeights).toHaveLength(3);
  for (let i = 0; i < vertices.length; i += 3)
    if (vertices[i + 2] === 360) {
      const { centre, height, slope } = sumy.seam.profile!;
      expect(vertices[i + 1]).toBeCloseTo(height + (4000 + vertices[i]! - centre) * slope, 3);
    }
  expect(surveyLandCutout(sumy, 4000, -16000)).toEqual([4000, -16000, 5000, -15640]);
});
