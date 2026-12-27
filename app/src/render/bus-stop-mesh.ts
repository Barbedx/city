// A bus stop beside the road: a sign with the route numbers and, where the map has none, a
// shelter. Local -z is the way of the outbound buses, the road lies towards -x.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { SHELTER } from '../bus/ground';
import { groundShades } from './light/page-light-state';
import { boardMesh } from './bus-board';
import { boxMesh, type Box, type Colour } from './bus-parts';

const POST: Colour = [0.55, 0.57, 0.6];
const BLUE: Colour = [0.09, 0.3, 0.65];
const WOOD: Colour = [0.51, 0.335, 0.19];
const DARK_WOOD: Colour = [0.39, 0.235, 0.13];
const PANEL: Colour = [0.23, 0.39, 0.4];
const STEEL: Colour = [0.086, 0.275, 0.257];
const FOOT: Colour = [0.115, 0.14, 0.145];
const ZINC: Colour = [0.52, 0.56, 0.58];
const EDGE: Colour = [0.34, 0.38, 0.4];
const CONCRETE: Colour = [0.54, 0.52, 0.48];
const PLINTH: Colour = [0.31, 0.3, 0.285];
const PLATE_Y_M = 2.3;
const ROOF_HEIGHT_M = 2.56;
const ROOF_DEPTH_M = 1.94;
const ROOF_LENGTH_M = 3.8;
const BASE_DEPTH_M = 0.6;
export interface StopModel {
  readonly root: TransformNode;
  dispose(): void;
}

/** Galvanised canopy, painted steel posts and a slatted bench. The road is at -x. */
function shelterBoxes(): Box[] {
  const { x, z, top, width, length } = SHELTER;
  const back = x + 0.65;
  const roof = ROOF_HEIGHT_M;
  const front = x - 0.1 - ROOF_DEPTH_M / 2;
  const boxes: Box[] = [
    // The foundation goes into the bank even where the path slopes away.
    [PLINTH, width, BASE_DEPTH_M, length, x, top - 0.06 - BASE_DEPTH_M / 2, z],
    [CONCRETE, width, 0.06, length, x, top - 0.03, z],
    [ZINC, ROOF_DEPTH_M, 0.048, ROOF_LENGTH_M, x - 0.1, roof, z],
    [EDGE, 0.07, 0.125, ROOF_LENGTH_M, x + 0.84, roof - 0.05, z],
    [STEEL, 0.09, 0.11, 3.54, x - 0.64, roof - 0.1, z],
    [STEEL, 0.09, 0.11, 3.54, back, roof - 0.1, z],
    [PANEL, 0.045, 1.58, 3.28, back, 1.14, z],
    [STEEL, 0.085, 0.065, 3.32, back, 1.96, z],
    [FOOT, 0.085, 0.065, 3.32, back, 0.32, z],
    [ZINC, 0.05, 0.22, ROOF_LENGTH_M, front, roof - 0.105, z],
    [EDGE, 0.055, 0.03, ROOF_LENGTH_M, front, roof - 0.22, z],
    // The bin has a raised metal rim and an open dark top.
    [STEEL, 0.32, 0.43, 0.32, x - 1.6, 0.5, z - 2.3],
    [FOOT, 0.07, 0.82, 0.07, x - 1.6, -0.1, z - 2.3],
    [EDGE, 0.345, 0.04, 0.345, x - 1.6, 0.735, z - 2.3],
    [FOOT, 0.29, 0.01, 0.29, x - 1.6, 0.758, z - 2.3],
  ];
  for (const side of [-1, 1]) {
    const end = z + side * 1.65;
    boxes.push([EDGE, ROOF_DEPTH_M, 0.105, 0.048, x - 0.1, roof - 0.04, z + side * 1.88]);
    boxes.push([STEEL, 1.42, 0.15, 0.09, x, roof - 0.17, end]);
    for (const dx of [-0.64, 0.65]) {
      boxes.push([STEEL, 0.108, 2.4, 0.108, x + dx, 1.29, end]);
      boxes.push([FOOT, 0.12, 0.52, 0.12, x + dx, 0.36, end]);
      boxes.push([EDGE, 0.18, 0.03, 0.18, x + dx, 0.115, end]);
    }
    const leg = z + side * 0.86;
    boxes.push([FOOT, 0.38, 0.072, 0.065, x + 0.26, 0.51, leg]);
    boxes.push([FOOT, 0.09, 0.4, 0.09, x + 0.25, 0.3, leg]);
    boxes.push([FOOT, 0.055, 0.57, 0.055, x + 0.48, 0.76, leg]);
  }
  for (let i = 0; i < 3; i++) {
    const wood = i === 1 ? DARK_WOOD : WOOD;
    boxes.push([wood, 0.12, 0.043, 2.52, x + 0.13 + i * 0.135, 0.56, z]);
    boxes.push([wood, 0.042, 0.095, 2.52, x + 0.452, 0.777 + i * 0.11, z]);
  }
  for (let i = -14; i <= 14; i++) {
    const along = z + i * 0.13;
    boxes.push([EDGE, 0.018, 0.2, 0.037, front - 0.031, roof - 0.1, along]);
    boxes.push([EDGE, ROOF_DEPTH_M, 0.03, 0.041, x - 0.1, roof + 0.035, along]);
  }
  for (let i = -6; i <= 6; i++)
    boxes.push([STEEL, 0.039, 1.6, 0.048, back - 0.031, 1.14, z + i * 0.25]);
  return boxes;
}

export function createStopModel(
  scene: Scene,
  name: string,
  numbers: string,
  shelter: boolean,
): StopModel {
  const root = new TransformNode('bus/stop', scene);
  const own: Mesh[] = [];
  const add = (mesh: Mesh): Mesh => {
    mesh.parent = root;
    own.push(mesh);
    return mesh;
  };
  const solid: Box[] = [
    [POST, 0.075, 2.42, 0.075, 0, 0.7, 0],
    [FOOT, 0.1, 0.59, 0.1, 0, 0.15, 0],
    [BLUE, 0.74, 0.82, 0.05, 0, PLATE_Y_M, 0],
  ];
  if (shelter) solid.push(...shelterBoxes());
  const frame = add(boxMesh(scene, 'bus/stop-frame', solid));
  if (shelter)
    groundShades(scene)?.follow(frame, {
      width: ROOF_DEPTH_M,
      length: ROOF_LENGTH_M,
      height: ROOF_HEIGHT_M,
      centre: [SHELTER.x - 0.1, SHELTER.z],
    });
  const text = { lines: [`А ${numbers}`, name], paper: '#ffffff', ink: '#14438f' };
  // Readable from both ways along the road.
  for (const way of [1, -1]) {
    const plate = add(boardMesh(scene, `bus/stop-${way}`, 0.68, 0.74, text));
    plate.rotation.y = way > 0 ? 0 : Math.PI;
    plate.position.set(0, PLATE_Y_M, -0.06 * way);
  }
  return {
    root,
    dispose() {
      for (const mesh of own) mesh.dispose();
      root.dispose();
    },
  };
}
