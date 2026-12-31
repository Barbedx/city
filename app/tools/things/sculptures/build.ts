// bun tools/things/sculptures/build.ts
// The wooden figures of the park above the river, carved here from scratch (figures.ts); writes
// public/assets/things/sculptures. Triangles and boxes belong into EQUIPMENT
// (src/render/city/things/equipment.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { EQUIPMENT } from '../../../src/render/city/things/equipment';
import { FIGURES } from './figures';
import { modelOf, type Model } from './model';

const OUT = join(import.meta.dir, '../../../public/assets/things/sculptures');
/** The game draws the grain of a log on this material: src/render/city/things/library-pack.ts. */
const MATERIAL = 'carved_log';

function glb(title: string, { positions, normals, colours, indices }: Model): Promise<Uint8Array> {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const attribute = (
    array: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
    type: 'VEC3' | 'VEC4' | 'SCALAR',
  ) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array);
  const bytes = colours.flatMap(colour => [...colour.map(v => Math.round(255 * v)), 255]);
  const primitive = doc
    .createPrimitive()
    .setMaterial(doc.createMaterial(MATERIAL).setMetallicFactor(0).setRoughnessFactor(0.9))
    .setAttribute('POSITION', attribute(new Float32Array(positions.flat()), 'VEC3'))
    .setAttribute('NORMAL', attribute(new Float32Array(normals.flat()), 'VEC3'))
    .setAttribute('COLOR_0', attribute(new Uint8Array(bytes), 'VEC4').setNormalized(true))
    .setIndices(attribute(new Uint16Array(indices), 'SCALAR'));
  const mesh = doc.createMesh(title).addPrimitive(primitive);
  doc.createScene().addChild(doc.createNode(title).setMesh(mesh));
  return new NodeIO().writeBinary(doc);
}

mkdirSync(OUT, { recursive: true });
for (const name of Object.keys(FIGURES) as (keyof typeof FIGURES)[]) {
  const { triangles, box } = EQUIPMENT[name];
  const counts: number[] = [];
  for (const far of [false, true]) {
    const model = await modelOf(name, far);
    const file = `${name}${far ? '_far' : ''}`;
    const bytes = await glb(file, model);
    writeFileSync(join(OUT, `${file}.glb`), bytes);
    counts.push(model.indices.length / 3);
    const size = [Math.min, Math.max].map(pick =>
      [0, 1, 2].map(i => pick(...model.positions.map(p => p[i]!)).toFixed(2)).join(' '),
    );
    console.log(file, counts.at(-1), bytes.length, size.join(' … '));
    if (model.positions.some(p => p.some((v, i) => v < box[0][i]! || v > box[1][i]!)))
      console.warn(`${name}: reaches out of its box in EQUIPMENT`);
  }
  if (`${counts}` !== `${triangles}`) console.warn(`${name}: EQUIPMENT wants [${counts}]`);
}
