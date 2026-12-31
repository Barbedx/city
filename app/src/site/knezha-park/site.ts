import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { SurfaceIndex } from '../../drive/surface-index';
import { deck, railing } from './bridge';
import { Batch } from './geometry';
import { riverside } from './park';
import { shop } from './frontage';

export function createKnezhaPark(scene: Scene, index: SurfaceIndex) {
  const meshes: Mesh[] = [];
  const ground = new Batch(),
    frame = new Batch(),
    detail = new Batch(),
    park = new Batch();
  deck(ground, frame);
  railing(frame, detail);
  riverside(ground, park);
  shop(park);
  function draw(name: string, batch: Batch, range: number, paving = false) {
    const mesh = new Mesh(`knezha-park/${name}`, scene);
    const material = new StandardMaterial((paving ? 'house_path/' : '') + mesh.name, scene);
    material.specularColor = new Color3(0.085, 0.085, 0.085);
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
    if (paving) material.emissiveColor = new Color3(0.14, 0.16, 0.185);
    const data = new VertexData();
    data.positions = batch.positions;
    data.colors = batch.colors;
    data.indices = batch.indices;
    const normals: number[] = [];
    VertexData.ComputeNormals(batch.positions, batch.indices, normals, {
      useRightHandedSystem: true,
    });
    data.normals = normals;
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    mesh.addLODLevel(range, null);
    meshes.push(mesh);
    return mesh;
  }
  const paving = draw('walk', ground, 400, true);
  index.addTile(paving.name, [paving]);
  draw('iron', frame, 240);
  draw('locks', detail, 48);
  draw('park', park, 180);
  return () => {
    index.removeTile(paving.name);
    for (const mesh of meshes) mesh.dispose(false, true);
  };
}
