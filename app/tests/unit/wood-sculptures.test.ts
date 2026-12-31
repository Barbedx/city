// The wooden figures of the park: on the grass, clear of the walk, and solid only at their stump.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCityCollision } from '../../src/drive/city-collision';
import { insidePolygon } from '../../src/render/city/ground-map/plan-math';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import type { LibraryJson } from '../../src/render/city/things/library-types';
import { footprintOf, meet, wallOf } from '../../src/render/city/things/thing-places';
import { Batch } from '../../src/site/knezha-park/geometry';
import { riverside } from '../../src/site/knezha-park/park';
import type { Row } from '../../tools/things/site';

type Box = [number, number, number, number, number, number];
const { things } = JSON.parse(
  readFileSync(join(import.meta.dir, '../../public/assets/things/street.json'), 'utf8'),
) as { things: Record<string, Row[]> };
const solidOf = (name: keyof typeof EQUIPMENT) =>
  (EQUIPMENT[name] as LibraryJson['things'][string]).solid!;
const NAMES = (Object.keys(EQUIPMENT) as (keyof typeof EQUIPMENT)[]).filter(name =>
  name.startsWith('wood-'),
);
const figures = NAMES.map(name => {
  const [x, y, z, yaw] = things[name]![0]!;
  return {
    name,
    x,
    y,
    z,
    yaw,
    print: footprintOf({ box: EQUIPMENT[name].box.flat() as Box }, { x, z, yaw }),
  };
});

test('six figures stand in the park, each one once and within its budget', () => {
  expect(NAMES).toHaveLength(6);
  for (const name of NAMES) {
    expect(things[name], name).toHaveLength(1);
    expect(EQUIPMENT[name].triangles[0]!, name).toBeLessThanOrEqual(1500);
  }
});

test('nobody has to leave the walk for them, and there is room between them', () => {
  const ground = new Batch();
  riverside(ground, new Batch());
  const { positions: p, indices } = ground;
  for (const { name, print } of figures) {
    for (let u = -1; u <= 1; u += 0.25)
      for (let v = -1; v <= 1; v += 0.25) {
        const [a, b] = [u * print.halfX, v * print.halfZ];
        const x = print.x + a * print.cos + b * print.sin;
        const z = print.z - a * print.sin + b * print.cos;
        for (let i = 0; i < indices.length; i += 3) {
          const flat = [0, 1, 2].flatMap(k => [
            p[indices[i + k]! * 3]!,
            p[indices[i + k]! * 3 + 2]!,
          ]);
          expect(insidePolygon(flat, x, z), name).toBe(false);
        }
      }
    for (const other of figures)
      if (other.name !== name) expect(meet(print, other.print, 0.6), name).toBe(false);
  }
});

test('a car stops at the stump, and a walker passes a step beside it', () => {
  const city = createCityCollision({
    buildings: [],
    terrain: {
      x0: 300,
      z0: 300,
      cell: 200,
      n: 1,
      heights: [
        [24, 24],
        [24, 24],
      ],
    },
  });
  for (const { name, x, z, yaw } of figures) city.addSolid(wallOf(solidOf(name), { x, z, yaw }));
  for (const { name, x, z } of figures) {
    expect(city.collideCircle(x, z, 0.9).hit, name).toBe(true);
    for (const turn of [0, 1, 2, 3])
      expect(
        city.collideCircle(
          x + 1.1 * Math.cos((turn * Math.PI) / 2),
          z + 1.1 * Math.sin((turn * Math.PI) / 2),
          0.38,
        ).hit,
        name,
      ).toBe(false);
  }
});
