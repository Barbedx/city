import { expect, test } from 'bun:test';
import { busKind } from '../../src/bus/fleet';
import { busLines } from '../../src/bus/network';
import { BUS_KINDS, DOOR_WIDTH_M, routeBusKind, routeBusModel, SHAPES } from '../../src/bus/seats';
import { studioEntries } from '../../src/car-studio/vehicles';
import { GROUND_FLEET } from '../../src/render/army/fleet';
import { createBusModel } from '../../src/render/bus-mesh';
import { BUILT_IN_CARS } from '../../src/render/cars/page-cars';
import { parseCarManifest } from '../../src/traffic/car-catalog';
import { carDimensions } from '../../src/traffic/car-model';
import { fixture } from './bus-scene';

test('the scheduled fleet has two low-floor buses and one long-distance coach', () => {
  const fleet = busLines().flatMap(line =>
    Array.from({ length: line.buses }, (_, bus) => busKind({ line, bus })),
  );
  expect(fleet.filter(k => k === 'city')).toHaveLength(2);
  expect(fleet.filter(k => k === 'intercity')).toHaveLength(1);
  expect(fleet.filter(k => k === 'gazelle' || k === 'ruta').length).toBeGreaterThan(
    fleet.length / 2,
  );
  expect(new Set(fleet)).toEqual(new Set(BUS_KINDS));
});

test('studio includes every ground model exactly once, including those without files', async () => {
  const specs = parseCarManifest(
    await Bun.file(import.meta.dir + '/../../public/assets/cars/manifest.json').json(),
  )!;
  const entries = studioEntries(specs, () => [1]);
  const ids = entries.map(e => e.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const vehicle of [...specs, ...BUILT_IN_CARS, ...Object.values(GROUND_FLEET)])
    expect(ids).toContain(vehicle.id);
  for (const kind of BUS_KINDS) {
    const model = routeBusModel(kind);
    expect(routeBusKind(model)).toBe(kind);
    const entry = entries.find(e => e.id === model)!;
    expect(entry.dimensionsM).toEqual(carDimensions('van', model));
    expect(entry.driving).toBeDefined();
  }
  expect(entries.find(e => e.id === 'army-pickup')!.file).toBeUndefined();
});

for (const kind of BUS_KINDS.filter(k => SHAPES[k].van))
  test(`${kind}: door clears the whole opening, geometry is shared but poses are not`, () => {
    const { scene, engine } = fixture();
    try {
      const a = createBusModel(scene, kind, '1', 'Центр');
      const b = createBusModel(scene, kind, '2', 'Вокзал');
      const slider = (bus: typeof a) =>
        bus.root.getChildMeshes().find(m => m.name === 'bus/slider')!;
      expect(slider(a).geometry).toBe(slider(b).geometry);
      a.set(1, 0);
      expect(slider(a).position.z - slider(b).position.z).toBeCloseTo(DOOR_WIDTH_M);
      expect(slider(a).position.x).toBeGreaterThan(a.shape.width / 2);
      a.set(0, 0);
      expect(slider(a).position.asArray()).toEqual(slider(b).position.asArray());
      a.dispose();
      b.dispose();
      expect(scene.meshes).toHaveLength(0);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
