import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import { footprintOf, meet } from '../../src/render/city/things/thing-places';
import { CHANNEL, HARD } from '../../src/render/city/ground-map/cover-kinds';
import { layGround, measureGround } from '../../src/render/city/ground-map/ground-patches';
import { insidePolygon } from '../../src/render/city/ground-map/plan-math';
import type { Ground, YardPlan } from '../../src/render/city/ground-map/plan-types';
import { createTownIndex } from '../../src/render/city/ground-map/town-index';
import { SPECIES_NUMBER } from '../../src/render/forest/species';
import { townConifers } from '../../src/site/town-conifers';
import type { Row } from '../../tools/things/site';
import { lettering } from '../../tools/things/cafe/letters';

const { things } = JSON.parse(
  readFileSync(join(import.meta.dir, '../../public/assets/things/street.json'), 'utf8'),
) as { things: Record<string, Row[]> };
const [tent] = things['summer-tent']!;
const PARTS = [
  'summer-tent',
  'brick-fence',
  'brick-post',
  'brick-cafe',
  'concrete-pole',
  'kvass-trailer',
] as const;

test('the café of Armiiska street has its tent, a closed fence and blue spruces', () => {
  const [x, , z] = tent!;
  expect(Math.hypot(x - 281.6, z - 904.9)).toBeLessThan(1);
  const run = [...things['brick-fence']!, ...things['brick-post']!];
  for (const [i, [ax, , az]] of run.entries()) {
    if (!i) continue;
    const [bx, , bz] = run[i - 1]!;
    // No gap a leg fits through: half a section and half of what follows it.
    expect(Math.hypot(ax - bx, az - bz)).toBeLessThan(2.45);
  }
  const spruces = townConifers(() => 0).filter(p => p.species === SPECIES_NUMBER.blue_spruce);
  expect(spruces).toHaveLength(2);
  for (const tree of spruces) expect(Math.hypot(tree.x - x, tree.z - z)).toBeWithin(8, 20);
});

test('no part of a café stands in another one, and four squares have a tent as well', () => {
  expect(things['summer-tent']).toHaveLength(5);
  const prints = PARTS.flatMap(name =>
    things[name]!.map(([x, , z, yaw]) =>
      footprintOf(
        { box: EQUIPMENT[name].box.flat() as [number, number, number, number, number, number] },
        { x, z, yaw },
      ),
    ),
  );
  for (const [i, print] of prints.entries())
    // Rows are rounded to a centimetre.
    for (const other of prints.slice(i + 1)) expect(meet(print, other, -0.02)).toBe(false);
});

test('the tent stands on paving with the house behind it and the pole in front', async () => {
  const grounds = (await Bun.file(
    join(import.meta.dir, '../../public/assets/ground/grounds.json'),
  ).json()) as Ground[];
  const [plaza] = grounds.filter(({ kind }) => kind === 'plaza');
  const [x, , z, yaw] = tent!;
  for (const [u, v] of [
    [-2.4, -2.4],
    [2.4, -2.4],
    [2.4, 2.4],
    [-2.4, 2.4],
  ] as const)
    expect(
      insidePolygon(
        plaza!.points,
        x + u * Math.cos(yaw) + v * Math.sin(yaw),
        z - u * Math.sin(yaw) + v * Math.cos(yaw),
      ),
    ).toBe(true);
  const plan: YardPlan = { plots: [], areas: [], patches: [], spots: [] };
  layGround(createTownIndex([], []), measureGround(plaza!), plan);
  expect(plan.patches).toMatchObject([{ channel: CHANNEL.hard, kind: HARD.slabs, weight: 1 }]);
  expect(things['brick-cafe']).toHaveLength(1);
  expect(things['concrete-pole']).toHaveLength(1);
  expect(things['brick-cafe']![0]![2]).toBeLessThan(z - 5);
  expect(things['concrete-pole']![0]![2]).toBeGreaterThan(z + 3);
});

test('the kvass barrel stands beside the tent, stops a car and leaves room to pass', () => {
  expect(things['kvass-trailer']).toHaveLength(1);
  const { box, feel, solid } = EQUIPMENT['kvass-trailer'];
  expect(feel).toBe('solid');
  const flat = box.flat() as [number, number, number, number, number, number];
  // The wall one runs into covers the tank with its wheels and the shelf.
  expect(solid[2] - solid[0]).toBeGreaterThan(3);
  expect(solid[3] - solid[1]).toBeGreaterThan(1.5);
  const [x, , z, yaw] = things['kvass-trailer']![0]!;
  const barrel = footprintOf({ box: flat }, { x, z, yaw });
  for (const name of PARTS.slice(0, -1))
    for (const [ox, , oz, turn] of things[name]!) {
      const other = footprintOf(
        { box: EQUIPMENT[name].box.flat() as typeof flat },
        { x: ox, z: oz, yaw: turn },
      );
      expect(meet(barrel, other, 0.4), name).toBe(false);
    }
  const [tx, , tz] = tent!;
  expect(Math.hypot(x - tx, z - tz)).toBeLessThan(7);
});

test('the letters of a sign are level and stand evenly', () => {
  const [height, width] = [6, 1];
  const span = (text: string): [number, number] => {
    const xs = lettering(text, height, width).flatMap(face => face.map(([x]) => x));
    return [Math.min(...xs), Math.max(...xs)];
  };
  const ys = lettering('КВАС НА РОЗЛИВ', height, width).flatMap(face => face.map(([, y]) => y));
  expect(Math.min(...ys)).toBeCloseTo(-width / 2);
  expect(Math.max(...ys)).toBeCloseTo(height + width / 2);
  const wide = (text: string): number => span(text)[1] - span(text)[0];
  const gaps = ['КВ', 'ВА', 'АС'].map(pair => wide(pair) - wide(pair[0]!) - wide(pair[1]!));
  for (const gap of gaps) expect(gap).toBeWithin(0.55, 0.85);
});
