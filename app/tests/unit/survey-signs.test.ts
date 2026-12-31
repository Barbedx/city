import { expect, test } from 'bun:test';
import { decodeSurveyArt } from '../../src/survey-art';
import { SIGN, signUV } from '../../src/survey-signs';

const pack = (...signs: number[][]) =>
  new Uint16Array([SIGN, 0, signs.length, 0, ...signs.flat()]).buffer;
/** At (10, 20, 30), facing north (-Z): for a driver who goes south. */
const giveWay = [500, 2000, 1500, 1000, 0, 4, 0, 0];

test('a sign faces its driver, stands on its foot and is grey from behind', () => {
  const groups = decodeSurveyArt([['signs', pack(giveWay)]]);
  const face = groups.get(64 + 4)!;
  expect(face).toHaveLength(18);
  // The driver looks south, so the right-hand side is west (-X): the second corner.
  expect(face[0]!).toBeGreaterThan(10);
  expect(face[3]!).toBeLessThan(10);
  for (let i = 0; i < face.length; i += 3) {
    expect(face[i + 2]!).toBeLessThan(30);
    expect(face[i + 1]!).toBeGreaterThan(21.5);
  }
  const steel = groups.get(28)!;
  expect(Math.min(...steel.filter((_, i) => i % 3 === 1))).toBeCloseTo(19.55);
});

test('the plate under a sign shows the main road turned to the driver', () => {
  const groups = decodeSurveyArt([
    ['signs', pack([500, 2000, 1500, 1000, 0, 6, 2 + 2 * 4 + 1, 0])],
  ]);
  const kind = [...groups.keys()].find(k => k >= 96)!;
  expect(kind).toBe(96 + 9);
  const corner = (k: number, vertex: number) => {
    const uv: number[] = [];
    signUV(k, vertex, uv);
    return uv.map(v => Number(v.toFixed(2)));
  };
  // One quarter clockwise: the lower left corner shows what was at the lower right.
  expect(corner(kind, 0)).toEqual(corner(kind - 1, 1));
  expect(corner(kind, 5)).toEqual(corner(kind - 1, 0));
});

test('a sign beyond the cut at Okhtyrka is left out, and a broken record is refused', () => {
  expect(decodeSurveyArt([['signs', pack(giveWay)]], () => []).size).toBe(0);
  expect(() => decodeSurveyArt([['signs', pack([500, 2000, 1500, 0, 0, 4, 0, 0])]])).toThrow();
});
