import { expect, test } from 'bun:test';
import { WALL_FACADE } from '../../src/render/city/shaders/wall-facade';
import { WALL_FRAGMENT } from '../../src/render/city/shaders/wall-fragment';

/** `pick` of wall-kit.ts for a seed as the page stores it. */
const pick = (id: number, n: number): number => {
  const v = Math.sin(id * 91.7 + n * 37.3) * 4375.85;
  return v - Math.floor(v);
};
const seeds = Array.from({ length: 256 }, (_, i) => i / 255);
const [, bare] = /isCarved.*20\.0\) >= ([\d.]+) && !isShuttered\(seed\)/.exec(WALL_FACADE)!;
const [, plain] = /isShuttered.*25\.0\) >= ([\d.]+)/.exec(WALL_FACADE)!;
const isShuttered = (s: number): boolean => pick(s, 25) >= Number(plain);

test('carved windows are on some old houses, never on bare brick', () => {
  // houseCoat gives bare silicate and red brick to all below this number.
  const coats = [...WALL_FACADE.matchAll(/if \(n < ([\d.]+)\) return Coat\(vec3\(1\.0\)/g)];
  expect(Number(bare)).toBe(Math.max(...coats.map(([, n]) => Number(n))));
  const carved = seeds.filter(s => pick(s, 20) >= Number(bare) && !isShuttered(s));
  expect(carved.length / seeds.length).toBeWithin(0.25, 0.5);
});

test('only private houses get them', () => {
  expect(WALL_FRAGMENT.match(/carvedWindow\(/g)).toHaveLength(2);
  expect(WALL_FRAGMENT).toMatch(/if \(isHouse\) \{\s*if \(isCarved\(seed\)\) carvedWindow/);
});

test('plain shutters stay on every house that had them, plastered ones too', () => {
  expect(Number(plain)).toBe(0.6);
  expect(WALL_FRAGMENT).toContain('else dressWindow(o, w, s, trim, float(isShuttered(seed)))');
  const plastered = seeds.filter(s => pick(s, 20) >= Number(bare));
  const share = plastered.filter(isShuttered).length / plastered.length;
  expect(share).toBeWithin(0.25, 0.55);
});
