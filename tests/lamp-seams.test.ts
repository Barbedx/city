import { expect, test } from 'bun:test';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { readFileSync } from 'node:fs';
import { CITY_CARS_DIR } from '../scripts/export-city';

async function lampReader(model: string) {
  await MeshoptDecoder.ready;
  const bytes = readFileSync(new URL(model + '.glb', CITY_CARS_DIR));
  const end = 20 + bytes.readUInt32LE(12);
  const glb = JSON.parse(bytes.toString('utf8', 20, end));
  const bin = bytes.subarray(end + 8);
  function decode(accessor: number) {
    const view = glb.bufferViews[glb.accessors[accessor].bufferView];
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
    return result;
  }
  // All LODs index the same vertex streams. Part IDs are in the high alpha nibble.
  return function lampVertices(level: number, parts = [4, 5]) {
    const primitive = glb.meshes[level].primitives[0];
    const color = decode(primitive.attributes.COLOR_0);
    expect(glb.accessors[primitive.indices].componentType).toBe(5123);
    const ids = new Uint16Array(decode(primitive.indices).buffer);
    const selected = new Set(ids.filter(i => parts.includes(color[i * 4 + 3]! >> 4)));
    if (model === 'nexia') {
      // Rear lenses have a dedicated patch in the atlas below the original body texture.
      const uv = new Uint16Array(decode(primitive.attributes.TEXCOORD_0).buffer);
      for (const i of selected) {
        const u = (uv[2 * i]! / 65535) * 1024;
        const v = (uv[2 * i + 1]! / 65535) * 1088;
        expect(u >= 512 && u < 720 && v >= 1024).toBe(true);
      }
      for (let i = 0; i < ids.length; i += 3) {
        const face = ids.subarray(i, i + 3);
        if (face.some(id => selected.has(id))) expect(face.every(id => selected.has(id))).toBe(true);
      }
    }
    return selected;
  };
}

test('Tavria LOD 2 retains the lamp and fender atlas boundaries from LOD 1', async () => {
  const lampVertices = await lampReader('tavria');
  const reference = lampVertices(1);
  expect(reference.size).toBeGreaterThan(0);
  expect(lampVertices(2)).toEqual(reference);
});

test('Nexia rear lens vertices remain separate from the trunk on both reduced LODs', async () => {
  const lampVertices = await lampReader('nexia');
  const rear = lampVertices(0, [5]);
  expect(rear.size).toBeGreaterThan(0);
  for (const level of [1, 2]) expect(lampVertices(level, [5])).toEqual(rear);
});
