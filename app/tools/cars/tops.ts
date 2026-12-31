// How high one stands anywhere on each car model, for climbing onto cars:
//   bun tools/cars/tops.ts
// Reads public/assets/cars and writes src/drive/car-tops.json. Run it after a model changes.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { cybertruckGeometry } from '../../src/drive/hero/cybertruck-geometry';
import { heroModel } from '../../src/drive/hero/hero-car';
import { heroGeometry, type HeroGeometry } from '../../src/drive/hero/hero-geometry';
import { format, resolveConfig } from 'prettier';
import { shapeOf } from '../../src/drive/tops';
import { CYBERTRUCK_MODEL } from '../../src/drive/water-rules';
import { readCarFile } from '../../src/render/cars/car-file';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import { bodyWidth, carDimensions, type CarKind } from '../../src/traffic/car-model';
import { bodyDropM, PART_CLASS, PART_CLASS_STEP } from '../../src/traffic/car-parts';
import { hasFoldingRoof, ROOF_PIECE, ROOF_PIECES } from '../../src/traffic/car-roof';

const CELL_M = 0.15;
/** Nobody sinks between the seats of an open car: the feet stay this near under its doors, m. */
const SEAT_UNDER_DOOR_M = 0.35;
const DOOR_M = 0.95;
const ASSETS = `${import.meta.dir}/../../public/assets/cars`;

/** The middle one of the cells around: aerials, wipers and rails do not lift the feet. */
function smooth(tops: Float32Array, nx: number, nz: number): Float32Array {
  const out = tops.slice();
  for (let iz = 0; iz < nz; iz++)
    for (let ix = 0; ix < nx; ix++) {
      const near: number[] = [];
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const [x, z] = [ix + dx, iz + dz];
          const top = x < 0 || z < 0 || x >= nx || z >= nz ? NaN : tops[z * nx + x]!;
          if (!Number.isNaN(top)) near.push(top);
        }
      near.sort((a, b) => a - b);
      out[iz * nx + ix] = near[near.length >> 1] ?? NaN;
    }
  return out;
}

await MeshoptDecoder.ready;
const specs = parseCarManifest(await Bun.file(`${ASSETS}/manifest.json`).json())!;
const models: Record<string, { x0: number; z0: number; nx: number; tops: number[] }> = {};
for (const spec of specs) {
  const file = await Bun.file(`${ASSETS}/${spec.file}`).arrayBuffer();
  const { positions, indices, colours } = readCarFile(await decodeMeshoptGlb(file, MeshoptDecoder))
    .levels[0]!;
  const half = bodyWidth(spec) / 2;
  const box = [-half, -spec.length / 2, half, spec.length / 2] as const;
  for (const open of hasFoldingRoof(spec.id) ? [false, true] : [false]) {
    const kept = indices.filter((_, i) => {
      const code = colours[indices[i - (i % 3)]! * 4 + 3]!;
      // The lid of the boot closes again over the folded roof.
      const piece = (code % PART_CLASS_STEP) % ROOF_PIECES;
      const folds = piece !== ROOF_PIECE.none && piece !== ROOF_PIECE.lid;
      const glass = Math.floor(code / PART_CLASS_STEP) === PART_CLASS.glass;
      return !open || !(folds || glass);
    });
    const { nx, nz, tops } = shapeOf(
      kept.length,
      (i, out) => {
        for (let k = 0; k < 3; k++) out[k] = positions[kept[i]! * 3 + k]!;
        out[1]! -= bodyDropM(spec.id);
      },
      box,
      CELL_M,
    );
    const floor = open ? DOOR_M - SEAT_UNDER_DOOR_M : 0;
    models[spec.id + (open ? '/open' : '')] = {
      x0: box[0],
      z0: box[1],
      nx,
      // Centimetres.
      tops: [...smooth(tops, nx, nz)].map(top => Math.round(Math.max(top || 0, floor) * 100)),
    };
  }
}
// The cars the game builds itself.
const own: [id: string, geometry: HeroGeometry][] = [[CYBERTRUCK_MODEL, cybertruckGeometry()]];
for (const kind of ['sedan', 'hatchback', 'van'] as const)
  own.push([heroModel(kind), heroGeometry(kind)]);
for (const [id, { positions, indices }] of own) {
  const { length, width } = carDimensions(id.slice('hero/'.length) as CarKind, id);
  const box = [-width / 2, -length / 2, width / 2, length / 2] as const;
  const point = (i: number, out: Float64Array): void => {
    for (let k = 0; k < 3; k++) out[k] = positions[indices[i]! * 3 + k]!;
  };
  const { nx, nz, tops } = shapeOf(indices.length, point, box, CELL_M);
  const cm = [...smooth(tops, nx, nz)].map(top => Math.round((top || 0) * 100));
  models[id] = { x0: box[0], z0: box[1], nx, tops: cm };
}
const json = JSON.stringify({ cell: CELL_M, models });
await Bun.write(
  `${import.meta.dir}/../../src/drive/car-tops.json`,
  await format(json, { ...(await resolveConfig(import.meta.path)), parser: 'json' }),
);
