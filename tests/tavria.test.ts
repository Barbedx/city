import { expect, test } from 'bun:test';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { readFileSync } from 'node:fs';
import { CITY_CARS_DIR } from '../scripts/export-city';

test('Tavria LOD 2 retains the lamp and fender atlas boundaries from LOD 1', async () => {
  await MeshoptDecoder.ready;
  const bytes = readFileSync(new URL('tavria.glb', CITY_CARS_DIR));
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
  function lampVertices(level: number) {
    const primitive = glb.meshes[level].primitives[0];
    const color = decode(primitive.attributes.COLOR_0);
    expect(glb.accessors[primitive.indices].componentType).toBe(5123);
    const ids = new Uint16Array(decode(primitive.indices).buffer);
    return new Set(ids.filter(i => [4, 5].includes(color[i * 4 + 3]! >> 4)));
  }
  const reference = lampVertices(1);
  expect(reference.size).toBeGreaterThan(0);
  expect(lampVertices(2)).toEqual(reference);
});
