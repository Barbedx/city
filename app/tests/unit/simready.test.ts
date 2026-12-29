import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import catalog from '../../tools/simready/catalog.json';
import models from '../../public/assets/things/simready/models.json';

const root = join(import.meta.dir, '../../public/assets/things/simready');
const credits = readFileSync(join(root, 'CREDITS.txt'), 'utf8');
const io = new NodeIO();

test('the SimReady catalogue matches the shipped files and their credits', async () => {
  expect(models.map(m => m.name)).toEqual(catalog.models.map(m => m.name));
  expect(credits).toContain(catalog.revision);
  for (const [i, model] of models.entries()) {
    const recipe = catalog.models[i]!;
    expect(credits).toContain(recipe.package);
    expect(model.near.triangles).toBeLessThan(model.source);
    expect(model.far.triangles).toBeLessThan(model.near.triangles);
    let nearHeight = 0;
    for (const level of ['near', 'far'] as const) {
      const name = model.name + (level === 'far' ? '_far' : '');
      const data = readFileSync(join(root, name + '.glb'));
      expect(data.length, name).toBe(model[level].bytes);
      const doc = (await io.readBinary(data)).getRoot();
      expect(doc.listTextures(), name).toHaveLength(0);
      expect(doc.listMeshes(), name).toHaveLength(1);
      const mesh = doc.listMeshes()[0]!;
      expect(mesh.getName()).toBe(name);
      expect(mesh.listPrimitives()).toHaveLength(1);
      const p = mesh.listPrimitives()[0]!;
      const count = p.getIndices()!.getCount() / 3;
      expect(count, name).toBe(model[level].triangles);
      expect(count, name).toBeLessThanOrEqual(recipe[level]);
      const positions = p.getAttribute('POSITION')!;
      expect(p.getIndices()!.getMax([])[0]!).toBeLessThan(positions.getCount());
      expect(p.getAttribute('COLOR_0')!.getCount()).toBe(positions.getCount());
      expect(positions.getMin([])[1], name).toBeCloseTo(0, 4);
      const height = positions.getMax([])[1]!;
      if (level === 'near') nearHeight = height;
      expect(Math.abs(height / nearHeight - 1), name).toBeLessThan(0.08);
    }
  }
});
