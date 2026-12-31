import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BAY, GARAGES, garagePad, toolGarage, TOOL_PAD } from '../../src/drive/garages';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import type { Row } from '../../tools/things/site';

const { things } = JSON.parse(
  readFileSync(join(import.meta.dir, '../../public/assets/things/street.json'), 'utf8'),
) as { things: Record<string, Row[]> };

test('every garage has a complete set on the pad, outside the repair bay', () => {
  expect(TOOL_PAD.aside - TOOL_PAD.width / 2).toBeGreaterThan(BAY.width / 2);
  for (const name of ['tire-changer', 'floor-jack', 'compressor', 'tool-cart'] as const) {
    const rows = things[name]!;
    expect(rows).toHaveLength(GARAGES.length);
    for (const garage of GARAGES) {
      const nearby = rows.filter(([x, , z]) => Math.hypot(x - garage.x, z - garage.z) < BAY.length);
      expect(nearby, garage.street).toHaveLength(1);
      const [x, y, z, yaw] = nearby[0]!;
      expect(toolGarage(name, x, z)).toBe(garage);
      expect(y).toBe(
        things.compressor!.find(([cx, , cz]) => toolGarage('compressor', cx, cz) === garage)![1],
      );
      const c = Math.cos(garage.yaw),
        s = Math.sin(garage.yaw);
      const u = (x - garage.x) * c - (z - garage.z) * s - TOOL_PAD.aside;
      const v = (x - garage.x) * s + (z - garage.z) * c - TOOL_PAD.back;
      const turn = yaw - garage.yaw;
      const [a, , b] = EQUIPMENT[name].box[1];
      expect(
        Math.abs(u) + a * Math.abs(Math.cos(turn)) + b * Math.abs(Math.sin(turn)),
      ).toBeLessThan(TOOL_PAD.width / 2);
      expect(
        Math.abs(v) + b * Math.abs(Math.cos(turn)) + a * Math.abs(Math.sin(turn)),
      ).toBeLessThan(TOOL_PAD.depth / 2);
    }
  }
});

test('fridges face the street alongside a kiosk and generators are spaced out', () => {
  const kiosks = [...things.kiosk_a!, ...things.kiosk_b!];
  expect(things.fridge!.length).toBeGreaterThan(0);
  for (const [x, , z, yaw] of things.fridge!) {
    expect(
      kiosks.some(([kx, , kz, turn]) => {
        const across = Math.abs((x - kx) * Math.cos(turn) - (z - kz) * Math.sin(turn));
        return yaw === turn && across > 1.5 && Math.hypot(x - kx, z - kz) < 2.1;
      }),
    ).toBe(true);
  }
  const generators = things.generator!;
  expect(generators.length).toBeGreaterThan(0);
  for (const [i, [x, , z]] of generators.entries())
    expect(generators.slice(i + 1).every(([gx, , gz]) => Math.hypot(x - gx, z - gz) > 31.98)).toBe(
      true,
    );
});

test('pad and tools use the current surface including a raised strip across the middle', () => {
  const garage = { ...GARAGES[0]!, x: 0, z: 0, yaw: 0 };
  for (const y of [-5, 33]) {
    const pad = garagePad(garage, (x, z) => (Math.abs(z) < 0.3 && x > 2 ? y + 2 : y))!;
    expect(pad.top).toBeCloseTo(y + 2.08);
    expect(pad.top - pad.height).toBeLessThan(y);
  }
  expect(garagePad(garage, (x, z) => (z > 2 ? null : 5))).toBeNull();
  expect(toolGarage('generator', 0, 0)).toBeUndefined();
});
