import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CAR_SPECS } from '../src/car-specs';
import { doorOf } from '../src/car-doors';
import { CITY_CARS_DIR, loadCityCatalog } from '../scripts/export-city';
import { adaptCityCatalog, CAR_CATALOG_VERSION, type CarEntry } from '@city/cars';

const readAsset = (name: string) => readFileSync(new URL(name, CITY_CARS_DIR));
const manifest = JSON.parse(readAsset('manifest.json').toString()) as {
  version: number;
  license: string;
  models: {
    id: string;
    file: string;
    length: number;
    width: number;
    height: number;
    credits: string;
    levels: number[];
    weight?: number;
    paint?: CarEntry['asset']['paintSrgb'];
    wheels?: CarEntry['asset']['wheelsM'];
  }[];
};

function glbTriangleCounts(bytes: Buffer): number[] {
  expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
  expect(bytes.toString('ascii', 16, 20)).toBe('JSON');
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as {
    meshes: { primitives: { indices: number }[] }[];
    accessors: { count: number }[];
  };
  return gltf.meshes.map(({ primitives }) =>
    primitives.reduce((total, { indices }) => total + gltf.accessors[indices]!.count / 3, 0),
  );
}

describe('City cars catalog', () => {
  test('exports every manifest asset in order and checks its credits, bytes, hash and mesh LODs', async () => {
    const catalog = await loadCityCatalog();
    expect(catalog.version).toBe(CAR_CATALOG_VERSION);
    expect(manifest.version).toBe(catalog.source.manifestVersion);
    expect(catalog.source.manifestLicenseNotice).toBe(manifest.license);
    expect(catalog.cars.map(car => car.id)).toEqual(manifest.models.map(model => model.id));
    const creditsFile = readAsset('CARS-CREDITS.txt').toString();
    for (const [index, car] of catalog.cars.entries()) {
      const original = manifest.models[index]!;
      expect(car.asset.file).toBe(original.file);
      expect(car.asset.paintSrgb).toEqual(original.paint);
      expect(car.asset.wheelsM).toEqual(original.wheels);
      expect(car.weight).toBe(original.weight);
      expect(car.provenance.credits).toBe(original.credits);
      expect(creditsFile).toContain(original.file);
      const glb = readAsset(car.asset.file);
      expect(car.asset.bytes).toBe(glb.length);
      expect(car.asset.sha256).toBe(createHash('sha256').update(glb).digest('hex'));
      expect(car.asset.lod).toEqual(
        original.levels.map((triangles, level) => ({ level, triangles })),
      );
      expect(car.asset.lod.map(lod => lod.triangles)).toEqual(glbTriangleCounts(glb));
    }
    expect(JSON.parse(JSON.stringify(catalog))).toEqual(catalog);
  });

  test('preserves dimensions, exact driving rows and City cabin metadata', async () => {
    const { cars } = await loadCityCatalog();
    for (const [index, car] of cars.entries()) {
      const { length, width, height } = manifest.models[index]!;
      expect(car.dimensionsM).toEqual({ length, width, height });
      expect(car.collider).toEqual({
        kind: 'box',
        source: 'manifest-bounds',
        centerM: [0, height / 2, 0],
        sizeM: [width, height, length],
      });
      const { electric, ...spec } = CAR_SPECS[car.id]!;
      expect(car.driving).toEqual(spec);
      expect(car.propulsion).toBe(electric ? 'electric' : 'unknown');
      const door = doorOf(car.id);
      expect(car.cabin).toEqual(door ? { driverDoor: door } : null);
    }
    expect(cars.find(car => car.id === 'microlino')?.cabin?.driverDoor.cabin).toBe('front');
    expect(cars.find(car => car.id === 'jetta')?.propulsion).toBe('unknown');
    expect(cars.find(car => car.id === 'inster')?.propulsion).toBe('electric');
  });

  test('represents missing lookup data without adding fallback measurements', () => {
    const model = { ...manifest.models[0]!, id: 'future-model' };
    const { cars } = adaptCityCatalog(
      { ...manifest, models: [model] },
      {
        drivingSpecs: {},
        driverDoor: () => null,
      },
    );
    expect(cars[0]?.driving).toBeNull();
    expect(cars[0]?.propulsion).toBe('unknown');
    expect(cars[0]?.cabin).toBeNull();
  });

  test('rejects incompatible, duplicate and malformed manifest data', () => {
    const sources = { drivingSpecs: {}, driverDoor: () => null };
    const model = manifest.models[0]!;
    expect(() => adaptCityCatalog({ ...manifest, version: 2 }, sources)).toThrow('version 1');
    expect(() => adaptCityCatalog({ ...manifest, models: [model, model] }, sources)).toThrow(
      'Duplicate City car id',
    );
    expect(() =>
      adaptCityCatalog({ ...manifest, models: [{ ...model, levels: [1] }] }, sources),
    ).toThrow('LOD counts');
    expect(() =>
      adaptCityCatalog({ ...manifest, models: [{ ...model, file: '../car.glb' }] }, sources),
    ).toThrow('asset');
  });
});

test('variant-specific fuel requires attribution', () => {
  const sources = {
    driverDoor: () => null,
    drivingSpecs: {},
    powertrains: {
      vaz2107: { kind: 'petrol' as const, source: 'fixture A' },
      gazelle: { kind: 'diesel' as const, source: 'fixture B' },
    },
  };
  const { cars } = adaptCityCatalog(manifest, sources);
  expect(cars.find(c => c.id === 'gazelle')?.propulsion).toBe('diesel');
  expect(cars.find(c => c.id === 'vaz2107')?.provenance.propulsion).toBe('fixture A');
  sources.powertrains.gazelle.source = '';
  expect(() => adaptCityCatalog(manifest, sources)).toThrow('Missing source');
});
