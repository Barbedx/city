import { facadeCodes, dressWalls } from './survey-facades';
import type { SurveyArt } from './survey-art';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { surveyMesh, type SurveyGeometry, type SurveyPalette } from './survey-materials';

export const tileM = 1000;
export type Point = [number, number];
export type Index = { tiles: string[]; route: Point[] };
export type Tile = { mesh: Mesh; ground: Uint16Array; bed: Uint16Array; surface: Uint16Array[] };
export const keyAt = (x: number, z: number) => Math.floor(x / tileM) + '_' + Math.floor(z / tileM);

// The clipped ground triangles also define the navigable area, including holes.
export function groundAt(data: Uint16Array, x: number, z: number) {
  const u = (x - Math.floor(x / tileM) * tileM) * 50,
    v = (z - Math.floor(z / tileM) * tileM) * 50;
  for (let i = 0; i < data.length; i += 9) {
    const ax = data[i]!,
      az = data[i + 2]!,
      bx = data[i + 3]! - ax,
      bz = data[i + 5]! - az,
      cx = data[i + 6]! - ax,
      cz = data[i + 8]! - az;
    const d = bx * cz - bz * cx;
    if (!d) continue;
    const b = ((u - ax) * cz - (v - az) * cx) / d,
      c = (bx * (v - az) - bz * (u - ax)) / d;
    if (b >= 0 && c >= 0 && b + c <= 1)
      return ((1 - b - c) * data[i + 1]! + b * data[i + 4]! + c * data[i + 7]!) / 100;
  }
}

// The driving surface under a point: the highest drivable triangle there, so a raised road deck
// carries the car and the fields around it carry the rest.
export function surfaceAt(tile: Tile, x: number, z: number) {
  let top: number | undefined;
  for (const data of tile.surface) {
    const y = groundAt(data, x, z);
    if (y !== undefined && (top === undefined || y > top)) top = y;
  }
  return top;
}

export function decode(
  buffer: ArrayBuffer | null,
  key: string,
  palette: SurveyPalette,
  adapt?: (layer: number, positions: number[]) => number[],
  art: SurveyArt = [],
): Tile {
  const { groups, ...rest } = decodeLayers(buffer, adapt);
  const codes = facadeCodes(art);
  const uv = codes ? dressWalls(groups, codes) : undefined;
  return { mesh: surveyMesh(key, palette, groups, uv), ...rest };
}

export function decodeLayers(
  buffer: ArrayBuffer | null,
  adapt?: (layer: number, positions: number[]) => number[],
) {
  const groups: SurveyGeometry = new Map();
  const surface: Uint16Array[] = [];
  let ground = new Uint16Array(0),
    bed = new Uint16Array(0);
  if (buffer) {
    const view = new DataView(buffer);
    let offset = 0;
    for (let layer = 0; layer < 9; layer++) {
      const count = view.getUint32(offset, true);
      offset += 4;
      const data = new Uint16Array(buffer, offset, count * 3);
      if (count % 3) throw new Error('Incomplete survey triangle');
      offset += count * 6;
      if (layer === 0) ground = data;
      if (layer === 0 || layer === 4 || layer === 5 || layer === 6) surface.push(data);
      if (layer === 8) {
        bed = data;
        continue;
      }
      const decoded = Array.from(data, (value, i) => value / (i % 3 === 1 ? 100 : 50));
      const points = adapt ? adapt(layer, decoded) : decoded;
      if (layer !== 7) groups.set(layer, points);
      else {
        const walls: number[] = [],
          roofs: number[] = [];
        for (let i = 0; i < points.length; i += 9) {
          const triangle = points.slice(i, i + 9);
          const flat = triangle[1] === triangle[4] && triangle[1] === triangle[7];
          (flat ? roofs : walls).push(...triangle);
        }
        groups.set(7, walls);
        groups.set(23, roofs);
      }
    }
    if (offset !== buffer.byteLength) throw new Error('Trailing survey bytes');
  }
  return { groups, ground, bed, surface };
}
