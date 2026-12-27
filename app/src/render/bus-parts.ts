// Boxes and discs of one colour, joined into a single mesh: what the buses and their stops are
// made of. One shared material per scene; the colour is in the vertices.
import { BUS_TYRE_WIDTH_M } from '../bus/ground';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

export type Colour = readonly [number, number, number];
/** Size and middle of a box, and its colour. */
export type Box = [Colour, number, number, number, number, number, number];

const paints = new WeakMap<Scene, Map<string, StandardMaterial>>();

function paint(scene: Scene, glass: boolean): StandardMaterial {
  let kinds = paints.get(scene);
  if (!kinds) paints.set(scene, (kinds = new Map()));
  const key = glass ? 'glass' : 'solid';
  let made = kinds.get(key);
  if (!made) {
    made = new StandardMaterial(`bus/${key}`, scene);
    made.diffuseColor = Color3.White();
    // The inside of a bus is in the shadow of its own roof: it keeps some light of its own.
    made.emissiveColor = new Color3(0.16, 0.16, 0.16);
    made.specularColor = new Color3(0.08, 0.08, 0.08);
    made.backFaceCulling = false;
    if (glass) made.alpha = 0.41;
    kinds.set(key, made);
  }
  return made;
}

// Copy a unit cube straight into one set of buffers. A stop or a bus used to create,
// register, extract and dispose a temporary Babylon mesh for every box.
const unit = CreateBoxVertexData({ size: 1 });
const CORNERS = unit.positions!.length / 3;
const INDICES = unit.indices!.length;
export function busBoxes(boxes: readonly Box[]): VertexData {
  const count = boxes.length * CORNERS;
  const data = new VertexData();
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3);
  const colours = new Float32Array(count * 4),
    indices = new Uint16Array(boxes.length * INDICES);
  for (let i = 0; i < boxes.length; i++) {
    const [colour, w, h, d, x, y, z] = boxes[i]!;
    const start = i * CORNERS;
    for (let k = 0; k < CORNERS; k++) {
      const n = (start + k) * 3,
        offset = (start + k) * 4;
      const up = unit.positions![3 * k + 1]!;
      positions[n] = unit.positions![3 * k]! * w + x;
      positions[n + 1] = up * h + y;
      positions[n + 2] = unit.positions![3 * k + 2]! * d + z;
      // Sky light favours the upper edges. Thin horizontal strips stay uniform.
      const shade = 1 - Math.min(h, 1) * (0.5 - up) * 0.16;
      for (let j = 0; j < 3; j++) colours[offset + j] = colour[j]! * shade;
      colours[offset + 3] = 1;
    }
    normals.set(unit.normals!, start * 3);
    for (let k = 0; k < INDICES; k++) indices[i * INDICES + k] = unit.indices![k]! + start;
  }
  data.positions = positions;
  data.normals = normals;
  data.colors = colours;
  data.indices = indices;
  return data;
}

function joined(scene: Scene, name: string, parts: VertexData[], glass: boolean): Mesh {
  const [first, ...rest] = parts;
  if (rest.length) first!.merge(rest, true);
  const mesh = new Mesh(name, scene);
  first!.applyToMesh(mesh);
  mesh.material = paint(scene, glass);
  mesh.isPickable = false;
  return mesh;
}

export function detailedMesh(scene: Scene, name: string, data: VertexData) {
  return joined(scene, name, [data], false);
}

export function boxMesh(
  scene: Scene,
  name: string,
  boxes: Box[],
  glass = false,
  sides?: VertexData,
): Mesh {
  const data = busBoxes(boxes);
  return joined(scene, name, sides ? [data, sides] : [data], glass);
}

/** A wheel on its axle along x, with a light hub. */
export function wheelMesh(scene: Scene, name: string, radius: number): Mesh {
  const disc = (
    colour: Colour,
    diameter: number,
    height: number,
    tessellation = 24,
  ): VertexData => {
    const data = CreateCylinderVertexData({ diameter, height, tessellation });
    data.uvs = null;
    const values = new Float32Array((data.positions!.length / 3) * 4);
    for (let i = 0; i < values.length; i += 4) {
      values.set(colour, i);
      values[i + 3] = 1;
    }
    data.colors = values;
    data.transform(Matrix.RotationZ(Math.PI / 2));
    return data;
  };
  const metal: Colour = [0.66, 0.69, 0.74];
  const parts = [
    disc([0.06, 0.06, 0.07], radius * 2, BUS_TYRE_WIDTH_M),
    disc(metal, radius * 1.22, 0.346),
    disc([0.29, 0.31, 0.34], radius * 1.03, 0.358),
    disc(metal, radius * 0.57, 0.373),
    disc([0.12, 0.13, 0.15], radius * 0.32, 0.391),
  ];
  // Offset lugs give a visible rotation cue even at low speed.
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI * i) / 3;
    const bolt = disc(metal, 0.042, 0.38, 6);
    bolt.transform(
      Matrix.Translation(0, radius * 0.39 * Math.sin(angle), radius * 0.39 * Math.cos(angle)),
    );
    parts.push(bolt);
  }
  return joined(scene, name, parts, false);
}
