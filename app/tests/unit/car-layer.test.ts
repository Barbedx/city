import { expect, test } from 'bun:test';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PANE_STEPS, ROW_FLOATS } from '../../src/render/cars/car-format';
import { createCarLayer } from '../../src/render/cars/car-layer';
import { createCarLists } from '../../src/render/cars/car-lists';
import { createCarRows, type SectionName } from '../../src/render/cars/car-rows';
import { createCarStock, type StockLevel, type StockModel } from '../../src/render/cars/car-stock';
import { createMemoryLedger } from '../../src/render/city/memory-ledger';
import { createPageView } from '../../src/render/city/page-view';
import { createFrameBlock } from '../../src/render/light/frame-block';
import { CAR_FLOATS } from '../../src/traffic/car-instances';
import type { CarLibrary } from '../../src/traffic/car-library';
import type { CarBody } from '../../src/traffic/car-renderer';
import { fakeGl } from './city-fake-gl';
import { fakePass } from './city-pass-fixture';

const FOV = 0.8;
const size = { kind: 'sedan', length: 4, width: 1.6, height: 1.45 } as const;
/** Nearer than this the finest level is alone; with a band around it, m. */
const CHANGE_M = 14;
const near: StockLevel = { offset: 0, count: 900, solid: 840, interior: true, cabin: 300, row: 1 };
const far: StockLevel = { offset: 3600, count: 120, solid: 90, interior: true, row: 1 };
const MODEL: StockModel = {
  id: 'm',
  row: 1,
  levels: [near, far],
  starts: Float32Array.of(0, CHANGE_M),
  shape: new Float32Array(4),
};

/** What one frame hands to the card: the rows of each section, and the runs of indices drawn. */
function street(model = MODEL) {
  const sent = new Map<number, { used: number; data: Float32Array }>();
  const runs: { counts: number[]; offsets: number[] }[] = [];
  const gl = fakeGl({
    texSubImage2D: (...a: unknown[]) => {
      if (a.length !== 10) return;
      const [first, used, data, from] = [a[3], a[5], a[8], a[9]] as [
        number,
        number,
        Float32Array,
        number,
      ];
      sent.set(first, { used, data: data.slice(from, from + used * ROW_FLOATS) });
    },
    getExtension: () => ({
      multiDrawElementsWEBGL: (_: number, counts: Int32Array, ...a: unknown[]) => {
        const used = a[4] as number;
        const offsets = a[2] as Int32Array;
        runs.push({ counts: [...counts.slice(0, used)], offsets: [...offsets.slice(0, used)] });
      },
    }),
  });
  const frame = createFrameBlock(gl);
  const context = {
    ...fakePass(gl).context,
    frame,
    memory: createMemoryLedger(),
    raw: <T>(work: () => T): T => work(),
  };
  const lists = createCarLists();
  const layer = createCarLayer(context, {
    lists,
    stock: { ...createCarStock(context), revision: 1, find: () => model },
    triangleBudget: 1e9,
    picture: () => ({ height: 900, fov: FOV }),
    refreshSun: () => undefined,
    heights: {} as WebGLTexture,
    metresOfRed: 1,
  });
  const { sections } = createCarRows();
  const view = createPageView();
  return {
    lists,
    capacity: (name: SectionName) => sections[name].capacity,
    frame() {
      sent.clear();
      runs.length = 0;
      layer.prepare!(view);
      layer.draw!(view);
      const cars = [...runs];
      runs.length = 0;
      layer.drawLate!(view);
      return {
        cars,
        glass: [...runs],
        triangles: layer.stats.triangles,
        notes(name: SectionName): number[] {
          const rows = sent.get(sections[name].first);
          return Array.from(
            { length: rows?.used ?? 0 },
            (_, i) => rows!.data[i * ROW_FLOATS + 23]!,
          );
        },
      };
    },
  };
}

/** Half of a mix, in the note of a row of windows. */
const HALF = PANE_STEPS;

const place = (data: Float32Array, at: number, distance: number): void => {
  data.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -distance, 1], at);
};
const library = { spec: () => ({ id: 'm', ...size }) } as unknown as CarLibrary;

/** A street with cars at these distances. */
function streetWith(distances: number[], model?: StockModel) {
  const made = street(model);
  const list = made.lists.open(library, 'm', 'test', distances.length)!;
  distances.forEach((distance, i) => place(list.data, i * CAR_FLOATS, distance));
  list.count = distances.length;
  return made;
}

/** The body of a convertible, its roof down. */
function convertible(distance: number): CarBody {
  const m = new Float32Array(CAR_FLOATS);
  place(m, 0, distance);
  const mesh = { isEnabled: () => true, computeWorldMatrix: () => ({ m: m.slice(0, 16) }) };
  return {
    mesh: mesh as unknown as Mesh,
    size,
    look: new Float32Array(4),
    dent: new Float32Array(4),
    lean: new Float32Array(4),
    lights: false,
    roof: 1,
    model: 'm',
  };
}

test('an open convertible keeps clear windows while its levels mix', () => {
  const { lists, frame } = street();
  lists.addBody(convertible(CHANGE_M));
  const { cars, glass, notes, triangles } = frame();
  const [share, rest] = notes('fading');
  expect(share).toBeCloseTo(0.5);
  expect(rest).toBeCloseTo(-0.5);
  // Two more rows draw the cabin and the windows of both, wholly clear; the shells leave them out.
  expect(notes('open')).toEqual([HALF + 1, HALF + 1]);
  expect(cars[0]).toEqual({ counts: [0, near.cabin!], offsets: [far.offset, near.offset] });
  expect(cars.at(-1)).toEqual({
    counts: [near.solid - near.cabin!, far.solid],
    offsets: [near.cabin! * 4, far.offset],
  });
  expect(glass).toEqual([
    {
      counts: [far.count - far.solid, near.count - near.solid],
      offsets: [far.offset + far.solid * 4, near.solid * 4],
    },
  ]);
  expect(triangles).toBe((near.count + far.count) / 3);
});

test('under a closed roof no opaque pane of the coarser level shows through half-clear glass', () => {
  const { cars, notes } = streetWith([CHANGE_M]).frame();
  for (const note of notes('open')) {
    expect(note - HALF).toBeGreaterThan(0);
    expect(note - HALF).toBeLessThan(0.5);
  }
  expect(cars[0]!.counts).toEqual([0, near.cabin!]);
  expect(cars.at(-1)!.counts).toEqual([near.solid - near.cabin!, far.solid]);
});

test('two levels with cabins mix them like their shells', () => {
  const plain: StockLevel = { ...far, count: 420, solid: 390, cabin: 300 };
  const { cars, notes } = streetWith([CHANGE_M], { ...MODEL, levels: [near, plain] }).frame();
  // Nothing but the windows is left to the other rows.
  expect(notes('open')).toEqual([HALF + 1, HALF + 1]);
  expect(cars[0]!.counts).toEqual([0, 0]);
  expect(cars.at(-1)).toEqual({
    counts: [near.solid, plain.solid],
    offsets: [near.offset, plain.offset],
  });
});

test('the windows of two levels share the mix, from nothing to all', () => {
  const taken = (distance: number): number[] =>
    streetWith([distance])
      .frame()
      .notes('open')
      .map(note => Math.floor(note / 2) / PANE_STEPS);
  const [farther, nearer] = taken(CHANGE_M * 1.06);
  expect(nearer).toBeCloseTo(0.75, 1);
  expect(farther! + nearer!).toBe(1);
  expect(taken(CHANGE_M * 0.885)[0]).toBeGreaterThan(0.95);
  expect(taken(CHANGE_M * 0.87)).toEqual([0]);
});

test('levels with the same panes draw them once', () => {
  const plain: StockLevel = { ...near, offset: 1200, count: 600, solid: 540, cabin: undefined };
  const { glass } = streetWith([CHANGE_M], { ...MODEL, levels: [near, plain] }).frame();
  expect(glass).toEqual([{ counts: [near.count - near.solid], offsets: [near.solid * 4] }]);
});

test('the cabin shows from about as far as the finest level, in a small picture too', () => {
  const clear = (distance: number): number => streetWith([distance]).frame().notes('open')[0] ?? 0;
  expect(clear(CHANGE_M * 1.13)).toBe(0);
  expect(clear(CHANGE_M * 0.88)).toBeGreaterThan(0.5);
  expect(clear(CHANGE_M * 0.6)).toBe(1);
});

test('cars beyond the room for mixing change at once and none is lost', () => {
  const room = street().capacity('fading') / 2;
  const nearer = CHANGE_M * 0.95;
  const farther = CHANGE_M * 1.05;
  const { cars, notes } = streetWith([
    ...Array<number>(room).fill(CHANGE_M),
    ...Array<number>(5).fill(nearer),
    ...Array<number>(7).fill(farther),
  ]).frame();
  expect(notes('fading')).toHaveLength(room * 2);
  // The windows of the first cars fill their section, so the rest are drawn whole.
  expect(notes('solid')).toHaveLength(12);
  expect(cars[0]!.offsets.filter(offset => offset === far.offset)).toHaveLength(7);
  expect(cars[0]!.offsets.filter(offset => offset === near.cabin! * 4)).toHaveLength(5);
});
