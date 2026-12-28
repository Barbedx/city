// The folding roof: its pieces survive the model tool and the packer, and end up inside the boot.
import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { readCarFile } from '../../src/render/cars/car-file';
import { CAR_VERTEX_BYTES, PLACE_STEPS, ROOF_SHIFT } from '../../src/render/cars/car-format';
import { packCar } from '../../src/render/cars/car-pack';
import { createCarRows, pushRow } from '../../src/render/cars/car-rows';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { CAR_FLOATS } from '../../src/traffic/car-instances';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import {
  hasFoldingRoof,
  ROOF_LINKS,
  ROOF_PIECE,
  ROOF_PIECES,
  ROOF_STEPS,
  roofPoint,
  roofWidth,
} from '../../src/traffic/car-roof';

const root = resolve(import.meta.dir, '../../public/assets/cars');
const specs = parseCarManifest(await Bun.file(`${root}/manifest.json`).json())!;

async function packed(id: string) {
  const spec = specs.find(known => known.id === id)!;
  const glb = await Bun.file(`${root}/${spec.file}`).arrayBuffer();
  const { levels } = readCarFile(await decodeMeshoptGlb(glb, MeshoptDecoder));
  return packCar(levels, { id, size: spec, wheelRadius: () => 0.3 });
}

/** Points (y, z) of each piece in a level, and how many triangles join two pieces. */
function piecesOf(
  { vertices, indices, levels }: Awaited<ReturnType<typeof packed>>,
  level: number,
) {
  const shorts = new Int16Array(vertices.buffer);
  const { first, count } = levels[level]!;
  const points = new Map<number, [number, number][]>();
  let torn = 0;
  for (let i = first; i < first + count; i += 3) {
    const pieces = [0, 1, 2].map(k => {
      const at = (indices[i + k]! * CAR_VERTEX_BYTES) / 2;
      const piece = (shorts[at + 3]! >> ROOF_SHIFT) & (ROOF_PIECES - 1);
      const list = points.get(piece) ?? [];
      points.set(piece, list);
      list.push([shorts[at + 1]! / PLACE_STEPS, shorts[at + 2]! / PLACE_STEPS]);
      return piece;
    });
    if (new Set(pieces).size > 1) torn++;
  }
  return { points, torn };
}

describe('folding roof', () => {
  test('every level carries whole pieces', async () => {
    const car = await packed('cabriolet');
    for (let level = 0; level < car.levels.length; level++) {
      const { points, torn } = piecesOf(car, level);
      expect(torn).toBe(0);
      for (const piece of Object.values(ROOF_PIECE))
        expect(points.get(piece)?.length ?? 0).toBeGreaterThan(5);
    }
  });

  test('no other car has pieces', async () => {
    for (const { id } of specs.filter(spec => !hasFoldingRoof(spec.id)))
      expect([...piecesOf(await packed(id), 0).points.keys()], id).toEqual([ROOF_PIECE.none]);
  });

  test('the open roof lies in the boot, under the closed lid', async () => {
    const spec = specs.find(({ id }) => id === 'cabriolet')!;
    const { points } = piecesOf(await packed('cabriolet'), 0);
    for (const piece of ['front', 'rear'] as const)
      for (const [y, z] of points.get(ROOF_PIECE[piece])!) {
        const [y0, z0] = roofPoint(piece, 0, y, z);
        expect(Math.hypot(y0 - y, z0 - z)).toBeLessThan(1e-9);
        const [height, along] = roofPoint(piece, 1, y, z);
        expect(height).toBeGreaterThan(0.3);
        expect(height).toBeLessThan(1.02);
        expect(along).toBeGreaterThan(0.9);
        expect(along).toBeLessThan(spec.length / 2 - 0.03);
      }
    for (const [y, z] of points.get(ROOF_PIECE.lid)!) {
      const [height, along] = roofPoint('lid', 1, y, z);
      expect(height).toBeCloseTo(y, 6);
      expect(along).toBeCloseTo(z, 6);
      // The shelf in front of it is under the lid by then.
      if (z < 1.2) expect(roofPoint('lid', 0.5, y, z)[0]).toBeGreaterThan(y + 0.6);
    }
  });

  test('the front panel stays on its links the whole way', () => {
    const [up, back] = ROOF_LINKS.link;
    for (let t = 0; t <= 1; t += 0.05)
      for (const name of ['arm', 'brace'] as const) {
        const [y, z] = ROOF_LINKS[name];
        const foot = roofPoint(name, t, y, z);
        expect(Math.hypot(foot[0] - y, foot[1] - z)).toBeLessThan(1e-9);
        const joint = roofPoint(name, t, y + up, z + back);
        const panel = roofPoint('front', t, y + up, z + back);
        expect(Math.hypot(joint[0] - panel[0], joint[1] - panel[1])).toBeLessThan(1e-9);
      }
  });

  test('the rear panel never leaves the body nor passes the tail', async () => {
    const { length } = specs.find(({ id }) => id === 'cabriolet')!;
    const points = piecesOf(await packed('cabriolet'), 0).points.get(ROOF_PIECE.rear)!;
    for (let t = 0; t <= 1; t += 0.05) {
      const now = points.map(([y, z]) => roofPoint('rear', t, y, z));
      expect(Math.min(...now.map(([y]) => y))).toBeLessThan(1.02);
      expect(Math.max(...now.map(([, z]) => z))).toBeLessThan(length / 2 - 0.05);
      expect(roofWidth('rear', t)).toBeGreaterThan(0.89);
    }
  });

  test('the row keeps the driver and the roof apart', () => {
    const rows = createCarRows();
    const { solid } = rows.sections;
    const car = new Float32Array(CAR_FLOATS);
    const extra = { note: 1, model: 0, sx: 1, sy: 1, sz: 1 };
    for (const [driver, roof] of [
      [true, 0],
      [false, 0.5],
      [true, 1],
    ] as const) {
      const index = pushRow(rows, solid, car, 0, null, [0, 0, 0], { ...extra, driver, roof });
      const who = rows.data[(solid.first + index) * 32 + 6 * 4 + 1]!;
      expect(who % 2).toBe(Number(driver));
      expect(Math.floor(who / 4) / ROOF_STEPS).toBe(roof);
    }
  });
});
