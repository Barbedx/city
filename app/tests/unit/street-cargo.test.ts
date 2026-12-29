import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GROUND_KIND } from '../../src/render/city/ground-kinds';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import { footprintOf, meet } from '../../src/render/city/things/thing-places';
import { furnishCargo } from '../../tools/things/cargo';
import { createSite, SOFT, type Row } from '../../tools/things/site';
import type { TownScan } from '../../tools/things/town-scan';

const shop = [0, 0, 20, 0, 20, 10, 0, 10, 0, 6];
const town: TownScan = {
  windows: [{ x: 5, z: 0, tx: -1, tz: 0 }],
  shelters: [],
  heightAt: () => 0,
  kindAt: () => GROUND_KIND.lawn,
  isTaken: (_, z) => Math.abs(z - 10) < 0.3,
};
const library = { version: 1 as const, things: EQUIPMENT };

test('a delivery goes to the opposite wall, never the shopfront or an obstructed approach', () => {
  const drive = { buildings: [shop], cars: [] };
  const site = createSite(town, library);
  furnishCargo(site, drive, []);
  expect(site.rows.cargo?.length).toBeGreaterThan(0);
  for (const rows of Object.values(site.rows))
    for (const [, , z] of rows) expect(z).toBeGreaterThan(10);
  for (const blocked of [
    { ...town, windows: [] },
    { ...town, windows: [...town.windows, { x: 5, z: 10, tx: 1, tz: 0 }] },
    { ...town, isTaken: (_: number, z: number) => z === 10 || z === 14 },
    { ...town, kindAt: () => GROUND_KIND.asphalt },
    { ...town, heightAt: (_: number, z: number) => z },
  ]) {
    const empty = createSite(blocked, library);
    furnishCargo(empty, drive, []);
    expect(empty.rows).toEqual({});
  }
});

test('a rejected group leaves both the occupied area and the next seed untouched', () => {
  const site = createSite(town, library);
  const item = { name: 'pallet', x: 2, z: 1, yaw: 0 };
  expect(site.putGroup([item, { ...item, x: 2.4 }], SOFT, 0.1, 0.1)).toBe(false);
  expect(site.putGroup([item, { ...item, x: 4, z: 10 }], SOFT, 0.1, 0.1)).toBe(false);
  const other = createSite(town, library);
  for (const s of [site, other]) expect(s.put('pallet', 2, 1, 0, SOFT)).toBe(true);
  expect(site.rows).toEqual(other.rows);
});

test('every unloading bay has cargo, company and room between its loads', () => {
  const { things } = JSON.parse(
    readFileSync(join(import.meta.dir, '../../public/assets/things/street.json'), 'utf8'),
  ) as { things: Record<string, Row[]> };
  const names = ['cargo', 'pallet', 'pallet-jack', 'crate', 'ibc'] as const;
  const loads = names.flatMap(name => {
    expect(things[name]!.length).toBeGreaterThan(0);
    const [lo, hi] = EQUIPMENT[name].box;
    const box = [...lo, ...hi] as const;
    return things[name]!.map(([x, , z, yaw]) => ({ name, ...footprintOf({ box }, { x, z, yaw }) }));
  });
  for (const a of loads) {
    const nearby = loads.filter(b => Math.hypot(a.x - b.x, a.z - b.z) < 5);
    expect(nearby.length).toBeGreaterThanOrEqual(3);
    expect(nearby.some(b => b.name === 'cargo')).toBe(true);
    expect(nearby.some(b => a !== b && meet(a, b, 0.07))).toBe(false);
  }
});
