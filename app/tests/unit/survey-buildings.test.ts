import { expect, test } from 'bun:test';
import { surveyGround } from '../../src/app/survey-ground';
import { surveyPackages } from '../../src/app/survey-catalog';
import { fitPitchedRoofs, groundBuildings } from '../../src/survey-buildings';

// A cut wall with the remaining roof fragment *after* the wall in the stream.
const wall = [0, 9.5, 0, 4, 9.5, 0, 0, 14, 0, 0, 14, 0, 4, 9.5, 0, 4, 14, 0];
const roof = [0, 14, 0, 4, 14, 0, 0, 14, 3];

test('a road cut cannot separate a roof from the wall or move the next building', () => {
  const other = wall.map((v, i) => (i % 3 === 0 ? v + 20 : v));
  const p = [...wall, ...other, ...roof];
  const moves = groundBuildings(p, x => (x === 4 ? 16 : 10));
  expect(p[4]).toBe(15.5);
  expect(p[13]).toBe(15.5);
  expect(p[1]).toBe(9.5);
  for (const i of [7, 10, 16, 37, 40, 43]) expect(p[i]).toBe(20);
  expect(p.slice(18, 36)).toEqual(other);
  expect(groundBuildings(p, x => (x === 4 ? 16 : 10))).toHaveLength(0);
  const art = [0, 13.9, 0, 4, 13.9, 0, 2, 16, 0];
  fitPitchedRoofs(art, moves);
  expect(art[1]).toBeCloseTo(19.9);
  expect(art[7]).toBe(22);
});

test('walls, roof and facade order survive lowering the ground on either survey map', () => {
  for (const pack of Object.values(surveyPackages)) {
    const tile = surveyGround(pack, 0, pack.seam.outward * 70000);
    tile.base(0, [0, 5, 0, 10, 5, 0, 0, 5, 10]);
    const p = tile.base(7, [...roof, ...wall]);
    expect(p).toHaveLength(27);
    expect(p[1]).toBeCloseTo(9 + pack.datumShift);
    expect(p[10]).toBeCloseTo(4.5 + pack.datumShift);
    expect(p[25]).toBeCloseTo(p[1]!);
  }
});

test('missing terrain and quantisation noise leave sound geometry alone', () => {
  const p = [...roof, ...wall];
  expect(groundBuildings(p, x => (x === 0 ? null : 10.01))).toHaveLength(0);
  expect(p).toEqual([...roof, ...wall]);
});

test('a raised path lifts the eaves, but a bridge does not, and the foot still reaches soil', () => {
  const pack = surveyPackages.sumy!;
  const tile = surveyGround(pack, 0, -70000);
  for (const [layer, y] of [
    [0, 10],
    [4, 15],
    [6, 30],
  ] as const)
    tile.base(layer, [0, y, 0, 10, y, 0, 0, y, 10]);
  const p = tile.base(7, [...roof, ...wall]);
  expect(p[1]).toBeCloseTo(19 + pack.datumShift);
  expect(p[10]).toBeCloseTo(9.5 + pack.datumShift);
});
