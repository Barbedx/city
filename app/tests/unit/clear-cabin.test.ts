import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { readCarFile } from '../../src/render/cars/car-file';
import { fitBody } from '../../src/render/cars/car-fittings';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { PART_CLASS } from '../../src/traffic/car-parts';
import { CAR_CABINS } from '../../src/traffic/car-cabin';
import { heroGeometry } from '../../src/drive/hero/hero-geometry';
import { parseCarManifest } from '../../src/traffic/car-catalog';

const root = resolve(import.meta.dir, '../../public/assets/cars');
const specs = parseCarManifest(await Bun.file(root + '/manifest.json').json())!;
async function shells(id: string) {
  if (id === 'hero/sedan') return [heroGeometry('sedan')];
  const { file, height } = specs.find(c => c.id === id)!;
  const glb = await decodeMeshoptGlb(
    await Bun.file(root + '/' + file).arrayBuffer(),
    MeshoptDecoder,
  );
  return readCarFile(glb)
    .levels.slice(0, 2)
    .map((body, i) => fitBody(body, id, height, i, i));
}

function surfaces(ray: Ray, body: Awaited<ReturnType<typeof shells>>[number]) {
  const { positions, indices, colours } = body;
  const hits: number[] = [];
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  for (let i = 0; i < indices.length; i += 3) {
    Vector3.FromArrayToRef(positions, 3 * indices[i]!, a);
    Vector3.FromArrayToRef(positions, 3 * indices[i + 1]!, b);
    Vector3.FromArrayToRef(positions, 3 * indices[i + 2]!, c);
    const hit = ray.intersectsTriangle(a, b, c);
    if (hit && hit.distance > 0 && hit.distance < ray.length)
      hits.push(colours[indices[i]! * 4 + 3]! >> 4);
  }
  return hits;
}

test.each(['jetta', 'police-corolla', 'police-duster', 'hero/sedan'])(
  '%s can see through side glass from either front seat',
  async id => {
    const seat = CAR_CABINS[id]!;
    for (const body of await shells(id)) {
      for (const s of [-1, 1]) {
        const eye = new Vector3(s * seat.x, seat.eye, seat.z);
        for (const z of [-0.5, 0]) {
          const ray = new Ray(eye, new Vector3(s, 0, z).normalize(), 1);
          expect(surfaces(ray, body)).toEqual([PART_CLASS.glass]);
        }
      }
    }
  },
);

test('the 2104 has no solid shelf between a seated player and their lap', async () => {
  const seat = CAR_CABINS.vaz2104!;
  for (const body of await shells('vaz2104')) {
    for (const x of [-seat.x, 0, seat.x]) {
      const eye = new Vector3(x, seat.eye, seat.z);
      const ray = new Ray(eye, new Vector3(0, -1, -0.72).normalize(), 0.56);
      expect(surfaces(ray, body)).toEqual([]);
    }
  }
});

test.each(['vaz2107', 'vaz2101', 'vaz2104', 'samara', 'tavria', 'nexia', 'octavia', 'gazelle'])(
  '%s leaves a clear line from the passenger eyes to the lap in both cabin levels',
  async id => {
    const seat = CAR_CABINS[id]!;
    for (const body of await shells(id)) {
      const eye = new Vector3(seat.x, seat.eye, seat.z);
      const ray = new Ray(eye, new Vector3(0, -1, -0.45).normalize(), 0.74);
      expect(surfaces(ray, body)).toEqual([]);
    }
  },
);
