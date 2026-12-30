// A garage of the street: a painted bay, a sign on a post, a stack of tyres and street equipment. The
// paint lies on the ground it is given, however that slopes.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BAY, GARAGE_NAME, TOOL_PAD, type Garage, type garagePad } from '../drive/garages';

const PAINT = new Color3(0.95, 0.72, 0.1);
const RUBBER = new Color3(0.06, 0.06, 0.07);
const CHEST = new Color3(0.7, 0.12, 0.08);
const STEEL = new Color3(0.5, 0.52, 0.55);
/** Paint over the ground, its stripes and how finely they follow it, m. */
const LIFT_M = 0.035;
const STRIPE_M = 0.14;
const PATCH_M = 0.5;
const CONCRETE = new Color3(0.48, 0.47, 0.44);
const SIGN = { width: 1.9, height: 1.1, bottom: 2 } as const;
const SIGN_PX = 256;
const TYRE = { height: 0.2, diameter: 0.64, count: 4 } as const;

/** Rectangles of paint in the bay: across from–to, along from–to, m. */
const STRIPES: readonly (readonly [number, number, number, number])[] = [
  [-BAY.width / 2, -BAY.width / 2 + STRIPE_M, -BAY.length / 2, BAY.length / 2],
  [BAY.width / 2 - STRIPE_M, BAY.width / 2, -BAY.length / 2, BAY.length / 2],
  [-BAY.width / 2, BAY.width / 2, -BAY.length / 2, -BAY.length / 2 + STRIPE_M],
  [-BAY.width / 2, BAY.width / 2, BAY.length / 2 - STRIPE_M, BAY.length / 2],
];

/** The mesh in world coordinates; `groundAt` gives the height of the drawn ground. */
export function createGarageMesh(
  scene: Scene,
  garage: Garage,
  groundAt: (x: number, z: number) => number,
  pad: ReturnType<typeof garagePad>,
): { dispose(): void } {
  const cos = Math.cos(garage.yaw);
  const sin = Math.sin(garage.yaw);
  /** `u` to the right, `v` backwards. */
  const world = (u: number, v: number): [number, number] => [
    garage.x + u * cos + v * sin,
    garage.z - u * sin + v * cos,
  ];
  const root = new Mesh('garage', scene);
  const materials: StandardMaterial[] = [];
  const paint = (name: string, colour: Color3): StandardMaterial => {
    const material = new StandardMaterial(`garage/${name}`, scene);
    material.diffuseColor = colour;
    material.emissiveColor = colour.scale(0.15);
    material.specularColor = Color3.Black();
    materials.push(material);
    return material;
  };

  const positions: number[] = [];
  const indices: number[] = [];
  for (const [u0, u1, v0, v1] of STRIPES) {
    const across = Math.ceil((u1 - u0) / PATCH_M);
    const along = Math.ceil((v1 - v0) / PATCH_M);
    const first = positions.length / 3;
    for (let i = 0; i <= across; i++)
      for (let j = 0; j <= along; j++) {
        const [x, z] = world(u0 + ((u1 - u0) * i) / across, v0 + ((v1 - v0) * j) / along);
        positions.push(x, groundAt(x, z) + LIFT_M, z);
        if (i === across || j === along) continue;
        const a = first + i * (along + 1) + j;
        indices.push(a, a + 1, a + along + 1, a + 1, a + along + 2, a + along + 1);
      }
  }
  const bay = new Mesh('garage/bay', scene);
  const data = new VertexData();
  Object.assign(data, {
    positions,
    indices,
    normals: positions.map((_, i) => (i % 3 === 1 ? 1 : 0)),
  });
  data.applyToMesh(bay);
  bay.material = paint('bay', PAINT);
  bay.material.backFaceCulling = false;
  bay.parent = root;

  const stand = (mesh: Mesh, v: number, up: number, material: StandardMaterial): Mesh => {
    const [x, z] = world(TOOL_PAD.aside, v);
    mesh.position.set(x, (pad?.top ?? groundAt(x, z)) + up, z);
    mesh.rotation.y = garage.yaw;
    mesh.material = material;
    mesh.parent = root;
    return mesh;
  };
  if (pad)
    stand(
      CreateBox('garage/pad', { ...TOOL_PAD, height: pad.height }, scene),
      TOOL_PAD.back,
      -pad.height / 2,
      paint('pad', CONCRETE),
    );
  const steel = paint('steel', STEEL);
  const top = SIGN.bottom + SIGN.height;
  stand(CreateCylinder('garage/post', { height: top, diameter: 0.1 }, scene), -2.4, top / 2, steel);
  const rubber = paint('rubber', RUBBER);
  const { height, diameter, count } = TYRE;
  for (let i = 0; i < count; i++)
    stand(
      CreateCylinder('garage/tyre', { height: height * 0.92, diameter, tessellation: 20 }, scene),
      0.2,
      height * (i + 0.5),
      rubber,
    );
  // Classic has no street layer. Keep its original little tool chest instead.
  if (!pad) {
    const chest = { width: 0.45, height: 0.8, depth: 0.7 };
    stand(CreateBox('garage/chest', chest, scene), 1.5, chest.height / 2, paint('chest', CHEST));
    const seam = { width: chest.width + 0.02, height: 0.025, depth: chest.depth + 0.02 };
    for (const up of [0.22, 0.42, 0.62])
      stand(CreateBox('garage/seam', seam, scene), 1.5, up, steel);
  }
  const texture = new DynamicTexture(
    'garage/sign',
    { width: SIGN_PX * 2, height: Math.round((SIGN_PX * 2 * SIGN.height) / SIGN.width) },
    scene,
    true,
  );
  const board = paint('sign', Color3.White());
  board.diffuseTexture = texture;
  board.emissiveTexture = texture;
  board.emissiveColor = new Color3(0.35, 0.35, 0.35);
  drawSign(texture);
  // One face for each way along the road.
  for (const turn of [0, Math.PI]) {
    const face = CreatePlane('garage/sign', SIGN, scene);
    stand(face, -2.4, SIGN.bottom + SIGN.height / 2, board);
    face.rotation.y += turn;
    face.position.x -= Math.sin(face.rotation.y) * 0.07;
    face.position.z -= Math.cos(face.rotation.y) * 0.07;
  }
  for (const mesh of root.getChildMeshes()) {
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
  }
  return {
    dispose() {
      root.dispose();
      for (const material of materials) material.dispose();
      texture.dispose();
    },
  };
}

function drawSign(texture: DynamicTexture): void {
  const { width, height } = texture.getSize();
  const g = texture.getContext() as CanvasRenderingContext2D;
  // A plane shows its picture mirrored in this right-handed scene.
  g.setTransform(-1, 0, 0, 1, width, 0);
  const [title, name] = GARAGE_NAME.split(/ (.*)/) as [string, string];
  g.fillStyle = '#143a6b';
  g.fillRect(0, 0, width, height);
  g.strokeStyle = '#f3b81a';
  g.lineWidth = 12;
  g.strokeRect(10, 10, width - 20, height - 20);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 140px system-ui, sans-serif';
  g.fillText(title, width / 2, height * 0.42);
  g.font = '700 50px system-ui, sans-serif';
  g.fillText(name, width / 2, height * 0.8);
  texture.update();
}
