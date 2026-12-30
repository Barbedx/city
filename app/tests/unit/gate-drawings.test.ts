import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WALL_FRAGMENT } from '../../src/render/city/shaders/wall-fragment';
import { GATE } from '../../src/render/city/shaders/wall-gates';

const generator = readFileSync(
  resolve(import.meta.dir, '../../../tools/world-builder/map/generator/gate_patterns.py'),
  'utf8',
);
const number = (name: string): number =>
  Number(new RegExp(`^${name} = ([\\d.]+)`, 'm').exec(generator)?.[1]);

test('the map and the shader agree on the drawings of the gates', () => {
  const names = /^PATTERNS = \((.*)\)$/m.exec(generator)![1]!;
  expect([...names.matchAll(/'(\w+)'/g)].map(match => match[1]!)).toEqual([...GATE.patterns]);
  expect(number('TILE_M')).toBe(GATE.tileM);
  expect(number('STRIP_M')).toBe(GATE.stripM);
  expect(number('STEP_U')).toBe(GATE.stepU);
});

test('only the pass of fences draws gates', () => {
  expect(WALL_FRAGMENT.match(/drawGate\(/g)).toHaveLength(2);
  expect(WALL_FRAGMENT.indexOf('void drawGate(')).toBeGreaterThan(
    WALL_FRAGMENT.indexOf('#ifdef CUT'),
  );
});
