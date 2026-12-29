import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import { footprintOf, meet } from '../../src/render/city/things/thing-places';
import { SPECIES_NUMBER } from '../../src/render/forest/species';
import { townConifers } from '../../src/site/town-conifers';
import type { Row } from '../../tools/things/site';

const { things } = JSON.parse(
  readFileSync(join(import.meta.dir, '../../public/assets/things/street.json'), 'utf8'),
) as { things: Record<string, Row[]> };
const [tent] = things['summer-tent']!;
const PARTS = ['summer-tent', 'brick-fence', 'brick-post'] as const;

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
