import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { layout } from '../playground/panels.js';
import { splitShell } from '../playground/cut.js';
import { loadCityCatalog, CITY_CARS_DIR } from '../scripts/export-city';

function area(g) {
  const triangle = new T.Triangle();
  const p = g.attributes.position,
    index = g.index.array;
  let total = 0;
  for (let i = 0; i < index.length; i += 3) {
    triangle.setFromAttributeAndIndices(p, index[i], index[i + 1], index[i + 2]);
    total += triangle.getArea();
  }
  return total;
}

test('every hinge has a surface and the panel cuts preserve shell area across all LODs', async () => {
  await MeshoptDecoder.ready;
  for (const car of (await loadCityCatalog()).cars) {
    const { parts, doors } = layout(car);
    expect(doors).toBeGreaterThan(0);
    expect(new Set(parts.map(p => p.key)).size).toBe(parts.length);
    const bytes = readFileSync(new URL(car.asset.file, CITY_CARS_DIR));
    const end = 20 + bytes.readUInt32LE(12);
    const glb = JSON.parse(bytes.toString('utf8', 20, end));
    const bin = bytes.subarray(end + 8);
    function decode(index, Type, size) {
      const view = glb.bufferViews[glb.accessors[index].bufferView];
      const ext = view.extensions.EXT_meshopt_compression;
      const result = new Uint8Array(view.byteLength);
      MeshoptDecoder.decodeGltfBuffer(
        result,
        ext.count,
        ext.byteStride,
        bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength),
        ext.mode,
        ext.filter,
      );
      return new T.BufferAttribute(new Type(result.buffer), size);
    }
    for (const {
      primitives: [p],
    } of glb.meshes) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', decode(p.attributes.POSITION, Float32Array, 3));
      g.setIndex(decode(p.indices, Uint16Array, 1));
      const surfaces = splitShell(g, parts).map(area);
      surfaces.forEach((a, i) =>
        expect(a, car.id + ' ' + (parts[i]?.key ?? 'body')).toBeGreaterThan(0.05),
      );
      expect(surfaces.reduce((a, b) => a + b, 0)).toBeCloseTo(area(g), 4);
    }
  }
}, 30000);
