// Vertex-coloured boxes and fixed fittings, joined into one mesh. Buses and their stops are
// made of. One shared material per scene; the colour is in the vertices.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Geometry } from '@babylonjs/core/Meshes/geometry';
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { turnsInPixels } from './bus-turn';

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
    else turnsInPixels(made);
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

function joined(
  scene: Scene,
  name: string,
  parts: VertexData[],
  glass: boolean,
  sliding = false,
): Mesh {
  const [first, ...rest] = parts;
  if (rest.length) first!.merge(rest, true);
  const mesh = new Mesh(name, scene);
  first!.applyToMesh(mesh, sliding);
  mesh.material = paint(scene, glass);
  mesh.isPickable = false;
  return mesh;
}

export function detailedMesh(
  scene: Scene,
  name: string,
  data: VertexData,
  glass = false,
  sliding = false,
) {
  return joined(scene, name, [data], glass, sliding);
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

interface SharedPart {
  geometry: Geometry;
  paint: Material;
}
const partsByScene = new WeakMap<Scene, Map<string, SharedPart>>();
/** Share buffers, never transforms. Babylon releases a geometry after the
 * last vehicle using it leaves the scene. The next one rebuilds it. */
export function sharedPart(scene: Scene, name: string, variant: string, make: () => Mesh): Mesh {
  let parts = partsByScene.get(scene);
  if (!parts) partsByScene.set(scene, (parts = new Map()));
  const key = name + '/' + variant;
  const found = parts.get(key);
  if (found && !found.geometry.isDisposed()) {
    const mesh = new Mesh(name, scene);
    found.geometry.applyToMesh(mesh);
    mesh.material = found.paint;
    mesh.isPickable = false;
    return mesh;
  }
  const next = make();
  parts.set(key, { geometry: next.geometry!, paint: next.material! });
  return next;
}
