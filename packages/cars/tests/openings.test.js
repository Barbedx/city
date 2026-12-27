import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { layout } from '../playground/panels.js';
import { splitShell } from '../playground/cut.js';
import { loadCityCatalog, CITY_CARS_DIR } from '../scripts/export-city';
import routeBuses from '../models/route-buses.json';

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
    if (car.id === 'gazelle') {
      const door = parts.slice(0, doors).find(part => part.key === 'slidingDoor');
      expect(door?.slide[0]).toBeGreaterThan(0);
      expect(door?.slide[1]).toBeGreaterThan(1);
    }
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
      const chunks = splitShell(g, parts);
      const surfaces = chunks.map(area);
      if (car.id === 'gazelle') {
        const index = parts.findIndex(part => part.key === 'slidingDoor');
        // Both the lower panel and the window must leave with the sliding door.
        const glass = new T.Raycaster(new T.Vector3(3, 1.6, 0), new T.Vector3(-1, 0, 0));
        const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
        const door = new T.Mesh(chunks[index], material);
        const shell = new T.Mesh(chunks.at(-1), material);
        expect(glass.intersectObjects([door, shell])[0]?.object).toBe(door);
      }
      surfaces.forEach((a, i) =>
        expect(a, car.id + ' ' + (parts[i]?.key ?? 'body')).toBeGreaterThan(0.05),
      );
      expect(surfaces.reduce((a, b) => a + b, 0)).toBeCloseTo(area(g), 4);
    }
  }
}, 30000);

test('route buses keep their original door pairs and downloadable geometry', () => {
  for (const bus of routeBuses) {
    const bytes = readFileSync(new URL(bus.asset.file, CITY_CARS_DIR));
    const end = 20 + bytes.readUInt32LE(12);
    const glb = JSON.parse(bytes.toString('utf8', 20, end));
    const bin = bytes.subarray(end + 8);
    expect(bytes.length).toBe(bus.asset.bytes);
    expect(new Bun.CryptoHasher('sha256').update(bytes).digest('hex')).toBe(bus.asset.sha256);
    const { animations, accessors, bufferViews, meshes, nodes } = glb;
    expect(animations.map(clip => clip.name)).toEqual(
      bus.id === 'route-bus-city'
        ? ['driver', 'passengerFront', 'passengerRear']
        : ['driver', 'passengerFront'],
    );
    expect(meshes.flatMap(mesh => mesh.primitives).reduce(
      (total, primitive) => total + accessors[primitive.indices].count / 3, 0,
    )).toBe(bus.asset.lod[0].triangles);
    expect(animations[0].channels[0].target.path).toBe('rotation');
    for (const clip of animations.slice(1)) {
      expect(clip.channels).toHaveLength(2);
      const distances = clip.channels.map(({ sampler, target }) => {
        expect(nodes[target.node].name).toMatch(/^bus\/door/);
        expect(target.path).toBe('translation');
        const { bufferView, byteOffset = 0 } = accessors[clip.samplers[sampler].output];
        const offset = (bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
        expect(bin.readFloatLE(offset + 24) - bin.readFloatLE(offset)).toBeCloseTo(0.1);
        return bin.readFloatLE(offset + 32) - bin.readFloatLE(offset + 8);
      });
      expect(distances[0]).toBeCloseTo(-0.56);
      expect(distances[1]).toBeCloseTo(0.56);
    }
  }
});
