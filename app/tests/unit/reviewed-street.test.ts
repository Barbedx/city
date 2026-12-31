import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Evidence } from '../../src/build/inventory';
import { GROUND_KIND } from '../../src/render/city/ground-kinds';
import type { LibraryJson } from '../../src/render/city/things/library-types';
import { sites } from '../../tools/map-inventory/sites';
import { applyReviewedLayout, checkReviewedLayout } from '../../tools/things/reviewed';
import { createSite, SOFT } from '../../tools/things/site';
import type { TownScan } from '../../tools/things/town-scan';

const library: LibraryJson = JSON.parse(
  readFileSync(join(import.meta.dir, '../../public/assets/things/things.json'), 'utf8'),
);
const town: TownScan = {
  windows: [],
  shelters: [],
  heightAt: () => 18,
  kindAt: () => GROUND_KIND.lawn,
  isTaken: () => false,
};

test('the station tent and ballast stay clear; furniture returns to the station and Yuriivskyi', () => {
  const site = createSite(town, library);
  for (const [model, x, z] of [
    ['bench_c', 2104.34, -675.83],
    ['bin_c', 2091.05, -653.05],
    ['bench_a', -176.14, 620.24],
    ['bin_a', -175.98, 622.05],
    ['flower_bed_round', -184.2, 700.43],
    ['kiosk_b', -186.38, 725.36],
  ] as const)
    expect(site.put(model, x, z, 0, SOFT)).toBe(true);
  expect(site.put('bin_c', 2086.15, -644.05, -1.18, SOFT)).toBe(true);
  applyReviewedLayout(site);
  checkReviewedLayout(site);
  expect(site.rows.bench_a).toEqual([[-176, 18, 627.76, 1.522, 0.28]]);
  expect(site.rows.bin_a).toEqual([[-176.09, 18, 629.55, 1.522, 0.53]]);
  expect(site.rows.bench_c).toEqual([
    [2118.97, 18, -631.55, 0.687, 0.97],
    [-184.2, 18, 700.43, 1.434, 0.26],
  ]);
  expect(site.rows.bin_c).toEqual([
    [2086.15, 18, -644.05, -1.18, 0.53],
    [2087.28, 18, -644.41, -1.174, 0.69],
    [-184.2, 18, 702.24, 1.434, 0.89],
  ]);
  expect(site.rows.flower_bed_round).toEqual([[-187.12, 18, 725.26, 1.434, 0.46]]);
  expect(site.rows.kiosk_b).toHaveLength(0);
  expect(site.put('bin_a', 2086.15, -644.05, 0, SOFT)).toBe(false);
  const first = structuredClone(site.rows);
  applyReviewedLayout(site);
  expect(site.rows).toEqual(first);
});

test('a rack proposed on the reviewed Yuriivskyi bench makes way, and only there', () => {
  const site = createSite(town, library);
  expect(site.put('bicycle_rack', -176, 627.76, 1.522, SOFT)).toBe(true);
  expect(site.put('bicycle_rack', -177.11, 645.22, 1.522, SOFT)).toBe(true);
  applyReviewedLayout(site);
  checkReviewedLayout(site);
  expect(site.rows.bicycle_rack?.map(([x, , z]) => [x, z])).toEqual([[-177.11, 645.22]]);
  expect(site.rows.bench_a).toEqual([[-176, 18, 627.76, 1.522, 0.28]]);
});

test('a blocked bin stops the plan without forcing its companion bench onto the map', () => {
  const site = createSite(
    { ...town, isTaken: (x, z) => Math.hypot(x + 184.2, z - 702.24) < 0.8 },
    library,
  );
  expect(() => applyReviewedLayout(site)).toThrow('yuriivskyi-4');
  expect(site.rows.bench_c?.some(([x]) => x === -184.2)).toBe(false);
});

test('inventory and final checks catch late additions and removals', () => {
  const site = createSite(town, library);
  applyReviewedLayout(site);
  const inventory = () => {
    const records: Evidence[] = [];
    sites(records, site.rows);
    return records.filter(r => r.id.startsWith('reviewed/'));
  };
  const approved = inventory();
  expect(approved).toHaveLength(12);
  expect(approved.every(r => r.status === 'matched')).toBe(true);
  expect(site.put('bench_c', 2104.34, -675.83, 0, SOFT)).toBe(true);
  expect(() => checkReviewedLayout(site)).toThrow('Unexpected bench_c');
  expect(inventory().find(r => r.id === 'reviewed/station-tent/clear')?.status).toBe('different');
  site.rows.bench_c!.pop();
  site.rows.bin_c!.shift();
  expect(() => checkReviewedLayout(site)).toThrow('station-platform');
  expect(inventory().find(r => r.id === 'reviewed/station-platform/bin_c')?.status).toBe('missing');
});
