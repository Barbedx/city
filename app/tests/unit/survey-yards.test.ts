import { expect, test } from 'bun:test';
import { decodeSurveyArt } from '../../src/survey-art';
import { panelUV, YARD_PANEL } from '../../src/survey-yards';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { createFences, type Fences } from '../../src/drive/fences';

function pack(...panels: number[][]) {
  return new Uint16Array([YARD_PANEL, 0, panels.length, 0, ...panels.flat()]).buffer;
}

const left = [500, 1000, 500, 700, 1010, 500, 135, 1];
const right = [900, 1010, 500, 1100, 1000, 500, 135, 1];
const gate = pack(
  left,
  right,
  [700, 1010, 500, 700, 1010, 600, 155, 20],
  [900, 1010, 500, 900, 1010, 600, 155, 20],
);

test('an unloaded yard never leaves an invisible obstacle; the open gate fits a car', () => {
  const rows: number[][] = [];
  const groups = decodeSurveyArt([['yards', gate]], undefined, rows);
  expect(rows).toHaveLength(4);
  expect(groups.get(41)).toHaveLength(36);
  expect(groups.get(44)).toHaveLength(36);
  expect(groups.get(28)).toHaveLength(72);
  let current: Fences | undefined = createFences(rows);
  const city = createCityCollision(
    {
      buildings: [],
      terrain: {
        x0: 0,
        z0: 0,
        cell: 100,
        n: 1,
        heights: [
          [0, 0],
          [0, 0],
        ],
      },
    },
    null,
    (x, z, r, visit) => current?.forEach(x, z, r, false, false, visit),
  );
  expect(city.collideCircle(12, 10.2, 0.35).hit).toBe(true);
  expect(city.collideBody(boxFromPose(12, 10, 0, 2.1, 0.95)).hit).toBe(true);
  expect(city.fenced(14, 11, 0.15)).toBe(true);
  for (let z = 7; z <= 14; z += 0.5) {
    expect(city.collideCircle(16, z, 0.35).hit).toBe(false);
    expect(city.collideBody(boxFromPose(16, z, 0, 2.1, 0.95)).hit).toBe(false);
  }
  current = undefined;
  expect(city.fenced(14, 11, 0.15)).toBe(false);
  expect(city.collideBody(boxFromPose(12, 10, 0, 2.1, 0.95)).hit).toBe(false);
});

test('the atlas stays on one strip on sloping ground, and the seam drops both representations', () => {
  const groups = decodeSurveyArt([['yards', pack(left)]]);
  const points = groups.get(41)!;
  const uv: number[] = [];
  for (let i = 0; i < 18; i += 3) panelUV(41, points, i, uv);
  expect(uv[2]).toBeCloseTo(4 / 1.2);
  expect(uv[1]).toBe(uv[3]);
  expect(uv[5]).toBeGreaterThan(uv[1]!);
  const rows: number[][] = [];
  expect(decodeSurveyArt([['yards', gate]], () => [], rows).size).toBe(0);
  expect(rows).toHaveLength(0);
  expect(() => decodeSurveyArt([['yards', gate.slice(0, -2)]])).toThrow();
  expect(() => decodeSurveyArt([['yards', pack([...left.slice(0, 7), 10])]])).toThrow();
});
