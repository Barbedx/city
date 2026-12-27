// Short sloped approaches on local streets. Paint and contact use the same triangles.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { SurfaceIndex } from '../drive/surface-index';
import { RISE_M, ZEBRA_HALF_M, type Bump } from '../drive/speed-bumps';

const DRAW_M = 145;
const PITCH_M = 1.05;
const ROAD = [0.105, 0.115, 0.13, 1];
const WHITE = [0.94, 0.94, 0.85, 1];
const AMBER = [1, 0.58, 0.025, 1];

function crossingMesh(scene: Scene, ground: SurfaceIndex, b: Bump, name: string) {
  const pos: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const count = Math.floor((b.half * 2) / PITCH_M);
  const step = (b.half * 2) / count;
  const h = ZEBRA_HALF_M;
  const profile = [
    -b.reach,
    -h - 0.9,
    -h - 0.22,
    -h,
    -h / 2,
    0,
    h / 2,
    h,
    h + 0.22,
    h + 0.9,
    b.reach,
  ];
  const vertex = (u: number, v: number, colour: number[]) => {
    const x = b.x + u * b.hx - v * b.hz,
      z = b.z + u * b.hz + v * b.hx;
    const base = ground.heightAt(x, z);
    if (base === null) return false;
    const up = Math.min(1, (b.reach - Math.abs(u)) / (b.reach - h));
    pos.push(x, base + RISE_M * up - 0.006 * (1 - up), z);
    colors.push(...colour);
    return true;
  };
  for (let i = 0; i < count * 4; i++) {
    const v = -b.half + (step * i) / 4,
      end = v + step / 4;
    for (let k = 1; k < profile.length; k++) {
      const a = profile[k - 1]!,
        c = profile[k]!;
      const middle = Math.abs((a + c) / 2);
      const stripe = i % 4 === 1 || i % 4 === 2;
      const colour =
        middle < h
          ? stripe
            ? WHITE
            : ROAD
          : stripe && middle > h + 0.22 && middle < h + 0.9
            ? AMBER
            : ROAD;
      const at = pos.length / 3;
      if (
        !vertex(a, v, colour) ||
        !vertex(c, v, colour) ||
        !vertex(c, end, colour) ||
        !vertex(a, end, colour)
      )
        return null;
      indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
  }
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = pos;
  data.indices = indices;
  data.colors = colors;
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, indices, normals);
  data.normals = normals;
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}

export function drawCrossings(
  scene: Scene,
  ground: SurfaceIndex,
  tables: Bump[],
  near: (x: number, z: number) => boolean,
) {
  const material = new StandardMaterial('road_minor', scene);
  material.backFaceCulling = false;
  material.specularColor = new Color3(0.06, 0.06, 0.06);
  const live = new Map<Bump, Mesh>();
  function remove(b: Bump, mesh: Mesh) {
    b.active = false;
    ground.removeTile(mesh.name);
    mesh.dispose();
    live.delete(b);
  }
  const tick = scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!eye) return;
    for (const b of tables) {
      const current = live.get(b);
      if (Math.hypot(b.x - eye.x, b.z - eye.z) > DRAW_M || !near(b.x, b.z)) {
        if (current) remove(b, current);
      } else if (!current && ground.kindAt?.(b.x, b.z) === 'asphalt') {
        const mesh = crossingMesh(scene, ground, b, `raised-zebra/${b.x}/${b.z}`);
        if (!mesh) continue;
        mesh.material = material;
        ground.addTile(mesh.name, [mesh]);
        b.active = true;
        live.set(b, mesh);
      }
    }
  });
  return () => {
    scene.onBeforeRenderObservable.remove(tick);
    for (const [b, mesh] of live) remove(b, mesh);
    material.dispose();
  };
}
