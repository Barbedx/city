// Heavy underlift: a short cab, tandem rear bogie, hydraulic boom and wheel fork.
// Bake the static pieces into a single vertex-coloured mesh on the first callout.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { groundShades } from '../render/light/page-light-state';
import { TRUCK_M, HITCH_M } from './traffic-incident';
import type { Scene } from '@babylonjs/core/scene';

export function recoveryTruck(scene: Scene, overhang: number) {
  const paint = new StandardMaterial('recovery/paint', scene);
  paint.specularColor = new Color3(0.18, 0.18, 0.18);
  const parts: Mesh[] = [];
  const yellow = '#ff8504',
    stripe = '#fff4de',
    black = '#0c1015',
    steel = '#8995a0',
    glass = '#132736',
    red = '#e94026';
  function tint(mesh: Mesh, hex: string) {
    const c = Color3.FromHexString(hex);
    const colors = [];
    for (let i = 0; i < mesh.getTotalVertices(); i++) colors.push(c.r, c.g, c.b, 1);
    mesh.setVerticesData('color', colors);
    mesh.isPickable = false;
    mesh.material = paint;
    parts.push(mesh);
    return mesh;
  }
  function box(
    color: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    tilt = 0,
  ) {
    const part = tint(CreateBox('recovery/part', { width, height, depth }, scene), color);
    part.position.set(x, y, z);
    part.rotation.x = tilt;
    return part;
  }
  box(black, 0, 0.61, 0, 1.85, 0.54, 5.95);
  box(yellow, 0, 1.1, -1.88, 2.16, 1.22, 2.18);
  box(glass, 0, 2, -1.83, 2.08, 1.02, 2);
  box(yellow, 0, 2.51, -1.85, 2.18, 0.17, 2.1);
  box(yellow, 0, 2, -0.84, 2.14, 1.03, 0.22);
  box(black, 0, 1.09, -2.975, 1.4, 0.59, 0.055);
  for (const y of [0.92, 1.08, 1.24]) box(steel, 0, y, -3.01, 1.34, 0.045, 0.04);
  box(steel, 0, 0.55, -2.98, 2.22, 0.26, 0.12);
  box(black, 0, 2.64, -1.9, 1.54, 0.1, 0.38);
  box(steel, 0, 1.02, 1.09, 2.13, 0.2, 3.72);
  box(black, 0, 1.46, -0.34, 1.34, 0.78, 0.68);
  box(yellow, 0, 1.89, 0.95, 0.52, 0.44, 3.35, -0.27);
  box(black, 0, 1.6, 1.19, 0.36, 0.2, 2.48, -0.45);
  box(black, 0, 1.72, 2.55, 0.26, 1.36, 0.28);
  for (const s of [-1, 1]) {
    box(black, s * 1.085, 1.71, -1.9, 0.028, 0.055, 2.15);
    box(black, s * 1.055, 2, -1.32, 0.035, 0.86, 0.05);
    box(steel, s * 1.089, 0.78, -1.08, 0.04, 0.055, 0.44);
    box(black, s * 1.068, 0.91, -0.8, 0.045, 0.13, 0.44);
    box(steel, s * 1.09, 1.08, -0.37, 0.06, 0.42, 0.58);
    box(black, s * 1.13, 1.1, -0.37, 0.025, 0.064, 0.24);
    box(black, s * 1.094, 1.19, -1.1, 0.018, 0.98, 0.025);
    box(black, s * 0.82, 1.85, 0.35, 0.125, 0.125, 1.98, 0.66);
    box(yellow, s * 1.02, 2, -2.8, 0.091, 1.03, 0.09);
    box(black, s * 1.16, 1.99, -2.68, 0.17, 0.4, 0.16);
    box(black, s * 1.09, 1.53, -1.34, 0.04, 0.09, 0.25);
    box(stripe, s * 1.087, 1.32, -1.89, 0.02, 0.16, 2.14);
    box(stripe, s * 0.89, 0.87, -2.991, 0.3, 0.22, 0.055);
    box(yellow, s * 0.89, 1.27, 1.06, 0.43, 0.46, 3.7);
    box(steel, s * 0.93, 1.52, 1.06, 0.38, 0.045, 3.72);
    box(red, s * 0.89, 0.71, 2.99, 0.31, 0.16, 0.05);
    box(yellow, s * 0.92, 1.85, -0.57, 0.15, 1.28, 0.16);
    for (let i = 0; i < 8; i++)
      box(i % 2 ? red : stripe, s * 1.11, 1.26, 1.13 + i * 0.22, 0.025, 0.33, 0.16, -0.38);
    for (const z of [-1.91, 1.05, 2.14]) {
      for (const [radius, x, color] of [
        [0.47, 0.94, black],
        [0.277, 1.105, steel],
        [0.138, 1.13, black],
      ] as const) {
        const wheel = tint(
          CreateCylinder(
            'recovery/wheel',
            { diameter: 2 * radius, height: radius > 0.4 ? 0.36 : 0.055, tessellation: 16 },
            scene,
          ),
          color,
        );
        wheel.position.set(s * x, 0.47, z);
        wheel.rotation.z = Math.PI / 2;
      }
    }
  }
  const body = Mesh.MergeMeshes(parts, true)!;
  body.name = 'recovery/truck';
  body.isPickable = false;
  groundShades(scene)?.follow(body, { width: 2.25, length: TRUCK_M, height: 2.5 });
  parts.length = 0;
  const axle = TRUCK_M / 2 + HITCH_M + overhang;
  box(black, 0, 0.24, (axle + 2.5) / 2, 0.41, 0.21, axle - 2.5);
  box(steel, 0, 0.1, axle, 2.22, 0.12, 0.58);
  for (const side of [-1, 1]) {
    box(yellow, side * 1.117, 0.14, axle, 0.055, 0.16, 0.88);
    box(yellow, side * 0.88, 0.16, axle - 0.34, 0.49, 0.18, 0.12);
    box(yellow, side * 0.88, 0.16, axle + 0.34, 0.49, 0.18, 0.12);
  }
  const fork = Mesh.MergeMeshes(parts, true)!;
  fork.parent = body;
  fork.isPickable = false;
  return { body, fork };
}
