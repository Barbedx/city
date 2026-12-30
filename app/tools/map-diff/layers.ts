import { quadCentre, rowCorners, type Pt } from '../../src/build/geometry';
import { paintOf } from '../../src/render/city/things/thing-store';
import { EQUIPMENT } from '../../src/render/city/things/equipment';
import type { LibraryJson } from '../../src/render/city/things/library-types';
import type { Things } from '../map-inventory/sites';
import type { Row } from './compare';

export function numeric(row: number[], n: number) {
  if (!Array.isArray(row) || row.length !== n || !row.every(Number.isFinite))
    throw Error(`Invalid ${n}-column row`);
}
export function street(things: Things, library: LibraryJson): Row[] {
  const models: LibraryJson['things'] = { ...library.things, ...EQUIPMENT };
  return Object.entries(things).flatMap(([model, rows]) => {
    if (!Object.hasOwn(models, model)) throw Error(`Unknown street model ${model}`);
    const palette = models[model]!.paints ?? [];
    const paints = palette.slice(1).map((_, i) => i + 1);
    return rows.map((row): Row => {
      numeric(row, 5);
      const [x, height, z, yaw, seed] = row;
      if (seed < 0 || seed > 1) throw Error(`Invalid seed for ${model}`);
      const paint = palette[Math.max(0, paintOf({ paints }, seed))] ?? null;
      return { key: `${model}/${x}/${z}`, at: [x, z], value: { model, height, yaw, seed, paint } };
    });
  });
}
export function trees(input: { species: string[]; trees: number[][] }): Row[] {
  return input.trees.map(row => {
    numeric(row, 6);
    const species = input.species[row[4]!];
    if (!species) throw Error('Invalid tree species');
    const at: Pt = [row[0]!, row[2]!];
    return {
      key: at.join('/'),
      at,
      value: { species, height: row[1], scale: row[3], yaw: row[5] },
    };
  });
}

interface World {
  buildingIds: (string | null)[];
  buildingAddresses: (string | null)[];
}
interface Shapes {
  buildings: number[][];
  regionBuildings: number[][];
  buildingParts: number[][];
}
export function buildings({ buildingIds, buildingAddresses }: World, drive: Shapes) {
  if (
    buildingIds.length !== drive.buildings.length ||
    buildingAddresses.length !== buildingIds.length
  )
    throw Error('Misaligned building metadata');
  const parents: string[] = [];
  const buildings: Row[] = [],
    anonymous: Row[] = [],
    regionBuildings: Row[] = [];
  function add(row: number[], region: boolean, i: number) {
    numeric(row, 10);
    const id = region ? null : buildingIds[i];
    if (id !== null && (!id || typeof id !== 'string')) throw Error('Invalid building ID');
    const key = id ?? `${region ? 'region' : 'town'}/${row.slice(0, 8).join('/')}`;
    parents.push(key);
    const target = region ? regionBuildings : id ? buildings : anonymous;
    target.push({
      key,
      at: quadCentre(rowCorners(row)),
      value: {
        outline: row.slice(0, 8),
        base: row[8],
        top: row[9],
        address: region ? null : buildingAddresses[i],
      },
    });
  }
  drive.buildings.forEach((row, i) => add(row, false, i));
  drive.regionBuildings.forEach((row, i) => add(row, true, i));
  // Region parts are numbered after ALL town colliders, including anonymous ones.
  const buildingParts = drive.buildingParts.map(row => {
    numeric(row, 9);
    const parent = parents[row[0]!];
    if (!parent) throw Error('Unknown building part owner');
    const outline = row.slice(1);
    return {
      key: `${parent}/${outline.join('/')}`,
      at: quadCentre(rowCorners(outline)),
      value: { parent, outline },
    };
  });
  return { buildings, anonymous, regionBuildings, buildingParts };
}

type Road = [string, Pt[]];
interface Drive extends Shapes {
  roadIds: string[];
  roads: Road[];
  regionRoads: Road[];
  streets: Road[];
  regionStreets: Road[];
  cars: number[][];
  bumps: number[][];
  regionFences: number[][];
  carStops: number[][];
  bridges: number[][];
  railings: number[][];
  supports: { key: string; x: number; z: number }[];
  signalHeads: { x: number; z: number }[];
  spawn: { x: number; z: number; yaw: number };
}
function sequences(rows: number[][], x = 0, z = 1): Row[] {
  return rows.map(row => ({ key: row.join('/'), at: [row[x]!, row[z]!], value: { row } }));
}
export function roads(d: Drive) {
  if (d.roadIds.length !== d.roads.length) throw Error('Misaligned road IDs');
  const lines = (rows: Road[], ids?: string[]): Row[] =>
    rows.map(([name, points], i) => ({
      key: ids?.[i] ?? JSON.stringify([name, points]),
      at: points[0],
      value: { name, points },
    }));
  return {
    roads: lines(d.roads, d.roadIds),
    streets: lines(d.streets),
    regionRoads: lines(d.regionRoads),
    regionStreets: lines(d.regionStreets),
    cars: sequences(d.cars),
    bumps: sequences(d.bumps),
    carStops: sequences(d.carStops),
    regionFences: sequences(d.regionFences),
    bridges: sequences(d.bridges, 1, 3),
    railings: sequences(d.railings, 0, 2),
    supports: d.supports.map((r): Row => ({ key: r.key, at: [r.x, r.z], value: r })),
    signals: d.signalHeads.map((r): Row => ({ key: `${r.x}/${r.z}`, at: [r.x, r.z], value: r })),
    spawn: [{ key: 'spawn', at: [d.spawn.x, d.spawn.z], value: d.spawn } satisfies Row],
  };
}
