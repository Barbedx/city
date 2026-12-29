import { expect, test } from 'bun:test';
import { surveyGround } from '../../src/app/survey-ground';
import { surveyPackages } from '../../src/app/survey-catalog';
import { surfaceHeightAt } from '../../src/drive/surface-arrays';
import { decodeSurveyArt } from '../../src/survey-art';
import { KERB, SHOULDER, VERGE, WALK } from '../../src/survey-walks';

const X = -25000,
  Z = 80000;
const pack = surveyPackages.poltava!;
function section(rise: number, kind = 1) {
  const end = (x: number) => [x, 10016, 500, x, 10000, kind === 1 ? 617 : 550, rise, kind];
  return new Uint16Array([WALK, 0, 1, 0, ...end(400), ...end(700)]).buffer;
}
function decode(bytes: ArrayBuffer) {
  const ground = surveyGround(pack, X, Z);
  const groups = decodeSurveyArt([['walks', bytes]], ground.art);
  const tile = ground.build()!;
  const height = (distance: number) =>
    surfaceHeightAt(tile, X + 11, Z + 10 + distance)! - pack.datumShift;
  return { groups, height };
}

test('visible kerb, walk and verge support the same wheel, including lowered entries', () => {
  const { groups, height } = decode(section(10));
  expect(groups.has(WALK)).toBe(true);
  expect(groups.has(KERB)).toBe(true);
  expect(groups.has(VERGE)).toBe(true);
  expect(height(0)).toBeCloseTo(100.16, 5);
  expect(height(0.1)).toBeCloseTo(100.26, 5);
  expect(height(1.1)).toBeCloseTo(100.2375, 4);
  expect(height(2.33)).toBeLessThan(100.05);
  expect(decode(section(0)).height(0.1)).toBeCloseTo(100.16, 5);
});

test('unsealed shoulders have no raised concrete; a parallel mapped path gets no copy', () => {
  const { groups, height } = decode(section(0, 3));
  expect([...groups.keys()]).toEqual([SHOULDER]);
  expect(height(0.5)).toBeCloseTo(100.0925, 4);
  expect(decode(section(10, 2)).groups.has(WALK)).toBe(false);
});

test('invalid sections fail closed', () => {
  const narrow = section(10);
  new Uint16Array(narrow, 8)[5] = 550;
  expect(() => decode(narrow)).toThrow();
  expect(() => decode(section(30))).toThrow();
  expect(() => decode(section(10, 3))).toThrow();
  expect(() => decode(section(10).slice(0, -2))).toThrow();
});

test('a lower bank changes the grass lip, not the crossfall under a pedestrian', () => {
  const bytes = section(10);
  const rows = new Uint16Array(bytes, 8);
  rows[4] = rows[12] = 9977;
  const { height } = decode(bytes);
  expect(height(0.2) - height(1.2)).toBeCloseTo(0.025, 5);
});
