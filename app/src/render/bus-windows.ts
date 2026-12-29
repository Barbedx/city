// One thin pane per opening. The solid model carries the rebates, gaskets and mullions.
// Only the last few vertices, on the plug doors, can move independently of the bus.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { DOOR_WIDTH_M, type BusShape } from '../bus/seats';
import type { CarDoor } from '../traffic/car-doors';
import { detailedMesh, type Colour } from './bus-parts';

// Keep van coachwork, rain and the blades on the same swept pane.
export const VAN_SILL_M = 1.16;
export const GLASS_TOP_M = 2.14;
export const COWL_M = 0.73;
export const VAN_PILLAR_M = { lower: 0.088, upper: 0.147 } as const;
export const vanCrownM = (length: number) => (length > 7 ? 1.42 : 1.24);
export const vanRake = (length: number) =>
  (vanCrownM(length) - COWL_M) / (GLASS_TOP_M - VAN_SILL_M);
export const WALL_M = 0.07;
export const SILL_M = 0.85;
export const NOSE_SILL_M = 0.75;
export const REAR_SILL_M = 1.1;
export const HEAD_M = 2.05;
export const RAKE = 0.089;
const LOWER: Colour = [0.163, 0.266, 0.284];
const UPPER: Colour = [0.046, 0.114, 0.141];
export interface Leaf {
  mesh: Mesh;
  z: number;
  way: 1 | -1;
}

export function between(shape: BusShape): [number, number][] {
  const list: [number, number][] = [];
  let from = -shape.length / 2;
  for (const door of shape.doors) {
    list.push([from, door - DOOR_WIDTH_M / 2]);
    from = door + DOOR_WIDTH_M / 2;
  }
  list.push([from, shape.length / 2]);
  return list.filter(([a, b]) => b - a > 0.05);
}

export const driverWall = (shape: BusShape, driver: CarDoor): [number, number][] => [
  [-shape.length / 2, driver.hinge],
  [driver.end, shape.length / 2],
];

/** The rake starts above the scuttle. Apply the same transform to the
 * structure, its glass, and the destination board. Keep the doors vertical. */
export function rake(data: VertexData, { length, floor }: BusShape) {
  const p = data.positions!,
    n = data.normals!;
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1]! - floor - NOSE_SILL_M;
    if (p[i + 2]! > -length / 2 + 0.38 || y <= 0) continue;
    p[i + 2] = p[i + 2]! + y * RAKE;
    const ny = n[i + 1]! - RAKE * n[i + 2]!;
    const inv = 1 / Math.hypot(n[i]!, ny, n[i + 2]!);
    n[i] = n[i]! * inv;
    n[i + 1] = ny * inv;
    n[i + 2] = n[i + 2]! * inv;
  }
  return data;
}

class Windows {
  positions: number[] = [];
  normals: number[] = [];
  colours: number[] = [];
  indices: number[] = [];
  pane(x: number, z: number, nx: number, nz: number, span: number, low: number, high: number) {
    const i = this.positions.length / 3;
    for (const [a, y, rgb] of [
      [-1, high, UPPER],
      [1, high, UPPER],
      [1, low, LOWER],
      [-1, low, LOWER],
    ] as const) {
      this.positions.push(x + (nz * a * span) / 2, y, z - (nx * a * span) / 2);
      this.normals.push(nx, 0, nz);
      this.colours.push(...rgb, 1);
    }
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  data() {
    const data = new VertexData();
    data.positions = new Float32Array(this.positions);
    data.normals = new Float32Array(this.normals);
    data.colors = new Float32Array(this.colours);
    data.indices = new Uint16Array(this.indices);
    return data;
  }
}

export function cabWindow(scene: Scene, span: number, floor: number) {
  const w = new Windows();
  w.pane(0, span / 2, -1, 0, span - 0.09, floor + SILL_M, floor + HEAD_M);
  return detailedMesh(scene, 'bus/driver-glass', w.data(), true);
}

export function glazing(root: Mesh, shape: BusShape, driver: CarDoor, leaves: Leaf[]) {
  const w = new Windows();
  const { floor: f, length, width } = shape;
  for (const s of [-1, 1]) {
    for (const [a, b] of s < 0 ? driverWall(shape, driver) : between(shape)) {
      w.pane((s * (width - WALL_M)) / 2, (a + b) / 2, s, 0, b - a - 0.07, f + SILL_M, f + HEAD_M);
    }
    w.pane(
      0,
      (s * (length - WALL_M)) / 2,
      0,
      s,
      width - 0.135,
      f + (s < 0 ? NOSE_SILL_M : REAR_SILL_M),
      f + HEAD_M,
    );
  }
  const moving = w.positions.length;
  for (const { mesh } of leaves) {
    const { x, z } = mesh.position;
    const span = DOOR_WIDTH_M / 2 - 0.096;
    w.pane(x, z, 1, 0, span, f + 0.478, f + 1);
    w.pane(x, z, 1, 0, span, f + 1, f + HEAD_M - 0.07);
  }
  const data = rake(w.data(), shape);
  const glass = detailedMesh(root.getScene(), 'bus/glass', data, true, true);
  glass.parent = root;
  const p = data.positions!;
  let previous = 0;
  return (open: number) => {
    if (open === previous) return;
    previous = open;
    let i = moving;
    const shift = Math.min(1, open * 3) * 0.1;
    for (const { mesh, z, way } of leaves) {
      const offset = way * open * (DOOR_WIDTH_M / 2 - 0.04);
      mesh.position.x = width / 2 - 0.04 + shift;
      mesh.position.z = z + offset;
      for (let end = i + 8 * 3; i < end; i += 3) {
        p[i] = mesh.position.x;
        p[i + 2] = w.positions[i + 2]! + offset;
      }
    }
    glass.updateVerticesData('position', p);
  };
}
