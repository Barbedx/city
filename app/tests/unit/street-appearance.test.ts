import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { worldRoot } from '../../../scripts/world-paths';
import { GROUND_KIND } from '../../src/render/city/ground-kinds';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import { paintOf } from '../../src/render/city/things/thing-store';
import { streetSeed } from '../../tools/things/appearance';
import { furnishCafes } from '../../tools/things/cafe';
import { SQUARES } from '../../tools/things/places';
import { createSite, SOFT, type Row } from '../../tools/things/site';
import type { TownScan } from '../../tools/things/town-scan';

const town: TownScan = {
  windows: [],
  shelters: [],
  heightAt: () => 0,
  kindAt: () => GROUND_KIND.lawn,
  isTaken: () => false,
};
const library = { version: 1 as const, things: EQUIPMENT };

test('every reviewed street seed survives, including zero and millimetre highway positions', () => {
  const { seeds } = JSON.parse(
    readFileSync(join(worldRoot, 'map/measured/street-appearance.json'), 'utf8'),
  ) as {
    seeds: Record<string, [number, number, number][]>;
  };
  let count = 0;
  for (const [name, rows] of Object.entries(seeds)) {
    for (const [x, z, seed] of rows) {
      expect(streetSeed(name, x, z)).toBe(seed);
      count++;
    }
  }
  expect(count).toBe(4988);
});

test('inserting and reordering accepted placements cannot repaint neighbours on another slope', () => {
  function plan(xs: number[], y: number, yaw: number) {
    const site = createSite({ ...town, heightAt: () => y }, library);
    for (const x of xs) expect(site.put('pallet', x, -32, yaw, SOFT)).toBe(true);
    return Object.fromEntries(site.rows.pallet!.map(([x, , , , seed]) => [x, seed]));
  }
  const original = plan([123.456, -7], 0, 0);
  expect(plan([2, -7, 9, 123.461], 2, 1)).toMatchObject(original);
  expect(original[123.46]).toBe(0.44);
  expect(streetSeed('cargo', 123.46, -32)).toBe(0.54);
});

test('the street planner restores reviewed placements after centimetre rounding', () => {
  const site = createSite(town, library);
  expect(site.put('summer-tent', 537.191, 390.418, 1, SOFT)).toBe(true);
  expect(site.rows['summer-tent']![0]).toEqual([537.19, 0, 390.42, 1, 0.77]);
});

test('PR #169: the square, not the spiral search result, chooses the canvas colour', () => {
  function tents(isTaken: TownScan['isTaken']) {
    const site = createSite({ ...town, isTaken }, library);
    furnishCafes(site);
    return site.rows['summer-tent']!;
  }
  const first = tents(() => false);
  const moved = tents((x, z) =>
    first.slice(1).some(([px, , pz]) => Math.hypot(px - x, pz - z) < 4),
  );
  const colours = ([, , , , seed]: Row) =>
    EQUIPMENT['summer-tent'].paints[Math.max(0, paintOf({ paints: [1, 2, 3] }, seed))];
  expect(first.map(colours)).toEqual(['1f7d63', '9c3b32', 'c9912f', '2b5f94', '2b5f94']);
  expect(moved.map(row => row[4])).toEqual(first.map(row => row[4]));
  for (const [
    i,
    {
      at: [x, z],
      reach,
    },
  ] of SQUARES.entries()) {
    const [px, , pz] = moved[i + 1]!;
    expect(Math.hypot(px - x, pz - z)).toBeLessThan(reach);
    expect([px, pz]).not.toEqual([first[i + 1]![0], first[i + 1]![2]]);
  }
});
