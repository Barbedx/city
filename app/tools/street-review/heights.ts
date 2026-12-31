// The height of the ground under a camera, m of the world, from the files of a map package.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { surveyPackages } from '../../src/app/survey-catalog';
import { groundAt, keyAt } from '../../src/survey-tile';

interface Grid {
  x0: number;
  z0: number;
  cell: number;
  n: number;
  heights: number[][];
}

function onGrid({ x0, z0, cell, n, heights }: Grid, x: number, z: number): number {
  const u = Math.min(Math.max((x - x0) / cell, 0), n - 1e-6);
  const v = Math.min(Math.max((z - z0) / cell, 0), n - 1e-6);
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const mix = (r: number[]) => r[i]! * (1 - u + i) + (r[i + 1] ?? r[i]!) * (u - i);
  return mix(heights[j]!) * (1 - v + j) + mix(heights[j + 1] ?? heights[j]!) * (v - j);
}

/** Drivable layers of a survey tile: ground, path, road, bridge (map/sumy/README.md). */
const DRIVEN = [0, 4, 5, 6];
function tileLayers(file: string): Uint16Array[] {
  if (!existsSync(file)) return [];
  const bytes = readFileSync(file);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
  const view = new DataView(buffer);
  const layers: Uint16Array[] = [];
  let offset = 0;
  for (let layer = 0; layer < 7; layer++) {
    const count = view.getUint32(offset, true);
    offset += 4;
    if (DRIVEN.includes(layer)) layers.push(new Uint16Array(buffer, offset, count * 3));
    offset += count * 6;
  }
  return layers;
}

export function heightReader(
  okhtyrka: string,
  town?: string,
  pack?: string,
): (x: number, z: number) => number {
  if (!town) {
    const { terrain } = JSON.parse(readFileSync(join(okhtyrka, 'drive.json'), 'utf8')) as { terrain: Grid }; // prettier-ignore
    return (x, z) => onGrid(terrain, x, z);
  }
  if (!pack || !surveyPackages[town]) throw Error('--town needs --package and a known town');
  const { datumShift } = surveyPackages[town];
  const tiles = new Map<string, Uint16Array[]>();
  return (x, z) => {
    const key = keyAt(x, z);
    if (!tiles.has(key)) tiles.set(key, tileLayers(join(pack, `${key}.bin`)));
    const heights = tiles.get(key)!.flatMap(layer => groundAt(layer, x, z) ?? []);
    return heights.length ? Math.max(...heights) + datumShift : NaN;
  };
}
