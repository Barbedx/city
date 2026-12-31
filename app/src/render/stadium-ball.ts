// What the five shots draw on the pitch: the ball with its shadow, the frames of the targets, the
// mark where the player looks and the first part of the way. Nothing else of the scene is touched.
import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Target } from '../game/five-shots';
import { BALL_M, toWorld, type Goal, type Spot } from '../game/goal-shot';

export interface StadiumBall {
  visible(on: boolean): void;
  /** Puts the ball down, or lets it roll on to there. */
  ball(at: Spot, grass: number): void;
  targets(list: readonly Target[]): void;
  /** Where the player looks, and points of the way there; null hides both. */
  aim(at: Spot | null, way?: readonly Spot[]): void;
  dispose(): void;
}

/** Twelve black patches: this far round each corner of an icosahedron, rad. */
const PATCH_RAD = 0.36;
const GOLDEN = (1 + Math.sqrt(5)) / 2;
const CORNERS = [-1, 1].flatMap(a =>
  [-GOLDEN, GOLDEN].flatMap(b => [
    new Vector3(0, a, b).normalize(),
    new Vector3(a, b, 0).normalize(),
    new Vector3(b, 0, a).normalize(),
  ]),
);
/** The frames hang this far before the goal line, m, so that the net does not cover them. */
const BEFORE_M = -0.1;
const FRAME_M = 0.05;
const SHADOW_FADE_M = 4;

function paintBall(ball: Mesh): void {
  const places = ball.getVerticesData(VertexBuffer.PositionKind)!;
  const colours: number[] = [];
  const at = new Vector3();
  for (let i = 0; i < places.length; i += 9) {
    // One colour a face keeps the edges of the patches sharp.
    at.set(
      places[i]! + places[i + 3]! + places[i + 6]!,
      places[i + 1]! + places[i + 4]! + places[i + 7]!,
      places[i + 2]! + places[i + 5]! + places[i + 8]!,
    ).normalize();
    const black = CORNERS.some(corner => Vector3.Dot(corner, at) > Math.cos(PATCH_RAD));
    const tone = black ? 0.05 : 1;
    for (let k = 0; k < 3; k++) colours.push(tone, tone, tone, 1);
  }
  ball.setVerticesData(VertexBuffer.ColorKind, colours);
}

export function createStadiumBall(scene: Scene, goal: Goal): StadiumBall {
  const materials: StandardMaterial[] = [];
  /** The light of the town goes by the name of a material: a `marker` shines by itself. */
  const paint = (name: string, glow = Color3.Black(), alpha = 1): StandardMaterial => {
    const material = new StandardMaterial(`stadium/${name}`, scene);
    material.disableLighting = name === 'marker';
    material.emissiveColor = glow;
    if (name !== 'leather') material.diffuseColor = Color3.Black();
    material.specularColor = Color3.Black();
    material.alpha = alpha;
    if (alpha < 1) material.transparencyMode = Material.MATERIAL_ALPHABLEND;
    materials.push(material);
    return material;
  };
  const leather = paint('leather');
  const gold = paint('marker', new Color3(1, 0.78, 0.12));
  const haze = paint('marker', new Color3(1, 0.85, 0.25), 0.22);
  // Seen on grass and on snow alike.
  const orange = paint('marker', new Color3(1, 0.36, 0.08));
  const dark = paint('shadow', Color3.Black(), 0.4);
  const meshes: Mesh[] = [];
  const keep = (mesh: Mesh, material: StandardMaterial): Mesh => {
    mesh.material = material;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    meshes.push(mesh);
    return mesh;
  };
  const ball = keep(CreateIcoSphere('stadium/ball', { radius: BALL_M, subdivisions: 8, flat: false, updatable: true }, scene), leather); // prettier-ignore
  // The builder shares no vertices once it is unindexed; smooth normals stay.
  ball.convertToUnIndexedMesh();
  paintBall(ball);
  ball.rotationQuaternion = Quaternion.Identity();
  const shadow = keep(CreateDisc('stadium/shadow', { radius: BALL_M * 1.15, tessellation: 20, sideOrientation: 2 }, scene), dark); // prettier-ignore
  shadow.rotation.x = Math.PI / 2;
  const bars = keep(CreateBox('stadium/frame', { size: 1 }, scene), gold);
  const panes = keep(CreateBox('stadium/pane', { size: 1 }, scene), haze);
  const eye = keep(CreateSphere('stadium/aim', { diameter: 0.17, segments: 8 }, scene), orange);
  const dots = keep(CreateSphere('stadium/way', { diameter: 0.075, segments: 6 }, scene), orange);
  const turn = Quaternion.RotationYawPitchRoll(Math.atan2(goal.ox, goal.oz), 0, 0);
  const place = (spot: Spot): Vector3 => {
    const { x, y, z } = toWorld(goal, spot);
    return new Vector3(x, y, z);
  };
  const row = (mesh: Mesh, matrices: readonly Matrix[]): void => {
    mesh.setEnabled(matrices.length > 0);
    if (!matrices.length) return;
    const data = new Float32Array(matrices.length * 16);
    matrices.forEach((matrix, i) => matrix.copyToArray(data, i * 16));
    mesh.thinInstanceSetBuffer('matrix', data, 16);
  };
  const slab = (left: number, right: number, low: number, high: number, deep: number): Matrix =>
    Matrix.Compose(
      new Vector3(right - left, high - low, deep),
      turn,
      place({ along: BEFORE_M, across: (left + right) / 2, up: (low + high) / 2 }),
    );
  const last = new Vector3();
  let rolled = false;
  row(bars, []);
  row(panes, []);
  row(dots, []);
  eye.setEnabled(false);

  return {
    visible(on) {
      ball.setEnabled(on);
      shadow.setEnabled(on);
    },
    ball(at, grass) {
      const next = place(at);
      const way = next.subtract(last);
      const far = way.length();
      if (rolled && far > 1e-4 && far < 3) {
        const axis = new Vector3(way.z, 0, -way.x);
        if (axis.lengthSquared() > 1e-10)
          ball.rotationQuaternion = Quaternion.RotationAxis(axis.normalize(), far / BALL_M).multiply(ball.rotationQuaternion!); // prettier-ignore
      }
      rolled = true;
      last.copyFrom(next);
      ball.position.copyFrom(next);
      shadow.position.set(next.x, goal.y + grass + 0.015, next.z);
      shadow.visibility = Math.max(0, 1 - (at.up - grass) / SHADOW_FADE_M);
    },
    targets(list) {
      const half = FRAME_M / 2;
      row(
        bars,
        list.flatMap(({ left, right, low, high }) => [
          slab(left, right, low, low + FRAME_M, half),
          slab(left, right, high - FRAME_M, high, half),
          slab(left, left + FRAME_M, low, high, half),
          slab(right - FRAME_M, right, low, high, half),
        ]),
      );
      row(
        panes,
        list.map(({ left, right, low, high }) => slab(left, right, low, high, 0.005)),
      );
    },
    aim(at, way = []) {
      eye.setEnabled(at !== null);
      if (at) eye.position.copyFrom(place({ ...at, along: 2 * BEFORE_M }));
      row(
        dots,
        way.map(spot => {
          const { x, y, z } = place(spot);
          return Matrix.Translation(x, y, z);
        }),
      );
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
