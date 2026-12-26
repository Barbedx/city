import type { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

export const tileM = 1000;
const palette = [
  '#a4b779',
  '#487949',
  '#518999',
  '#497f96',
  '#d5bd94',
  '#717477',
  '#918c82',
  '#d6c5ab',
  '#846f55',
];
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
  buffer: ArrayBuffer,
  key: string,
  scene: Scene,
  material: StandardMaterial,
  adapt?: (layer: number, positions: number[]) => number[],
): Tile {
  const view = new DataView(buffer),
    positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  let offset = 0,
    ground = new Uint16Array(0),
    bed = new Uint16Array(0);
  // Drivable layers: fields (0), paths and shoulders (4), road decks (5) and their slopes (0).
  const surface: Uint16Array[] = [];
  for (const [layer, hex] of palette.entries()) {
    const count = view.getUint32(offset, true);
    offset += 4;
    const data = new Uint16Array(buffer, offset, count * 3);
    offset += count * 6;
    if (layer === 0) ground = data;
    if (layer === 0 || layer === 4 || layer === 5) surface.push(data);
    if (layer === 8) {
      bed = data;
      continue;
    } // bed is for depth queries, below the opaque water
    const color = Color3.FromHexString(hex);
    const decoded = Array.from(data, (value, i) => value / (i % 3 === 1 ? 100 : 50));
    const points = adapt ? adapt(layer, decoded) : decoded;
    for (let i = 0; i < points.length; i += 9) {
      const a = Vector3.FromArray(points, i),
        b = Vector3.FromArray(points, i + 3),
        c = Vector3.FromArray(points, i + 6);
      const ab = b.subtract(a),
        ac = c.subtract(a);
      // Keep the survey's lighting scale for its unmodified geometry.
      ab.y *= 2;
      ac.y *= 2;
      const normal = Vector3.Cross(ab, ac).normalize();
      const light = 0.58 + 0.42 * Math.abs(normal.y + 0.5 * normal.x + 0.25 * normal.z);
      for (const p of [a, b, c]) {
        positions.push(p.x, p.y, p.z);
        colors.push(color.r * light, color.g * light, color.b * light, 1);
        indices.push(indices.length);
      }
    }
  }
  const mesh = new Mesh(key, scene),
    vertices = new VertexData();
  vertices.positions = positions;
  vertices.colors = colors;
  vertices.indices = indices;
  vertices.applyToMesh(mesh);
  mesh.material = material;

  return { mesh, ground, bed, surface };
}
