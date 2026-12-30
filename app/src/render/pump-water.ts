// The stream of a street pump: a thin clear rod of water that sways, and drops where it lands.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import type { Scene } from '@babylonjs/core/scene';
import { createPuffs, type PuffLook } from '../drive/puffs';

const DROPS_PER_S = 34;
const DROP: PuffLook = {
  color: [0.86, 0.93, 0.97],
  lifeS: 0.32,
  fromM: 0.006,
  toM: 0.028,
  alpha: 0.75,
  riseMps: 0.35,
};

export interface PumpWater {
  /** The water runs in this frame, from height `top` down to `bottom`. */
  run(x: number, top: number, z: number, bottom: number): void;
  /** Once a frame, after `run`. */
  update(dt: number): void;
  dispose(): void;
}

export function createPumpWater(scene: Scene): PumpWater {
  const material = new StandardMaterial('pump-water', scene);
  material.diffuseColor = new Color3(0.72, 0.84, 0.9);
  material.emissiveColor = new Color3(0.2, 0.25, 0.28);
  material.specularColor = new Color3(0.9, 0.95, 1);
  material.specularPower = 90;
  material.alpha = 0.62;
  // One metre long; it narrows as it falls.
  const stream = CreateCylinder(
    'pump-water',
    { height: 1, diameterTop: 0.042, diameterBottom: 0.03, tessellation: 10 },
    scene,
  );
  stream.material = material;
  stream.isPickable = false;
  stream.setEnabled(false);
  const drops = createPuffs(scene, 'pump-drops', 24);
  let runs = false;
  let age = 0;
  let owed = 0;
  return {
    run(x, top, z, bottom) {
      runs = true;
      stream.position.set(x, (top + bottom) / 2, z);
      stream.scaling.y = top - bottom;
    },
    update(dt) {
      if (stream.isEnabled() !== runs) stream.setEnabled(runs);
      if (runs) {
        age += dt;
        stream.scaling.x = 1 + 0.12 * Math.sin(age * 41);
        stream.scaling.z = 1 + 0.12 * Math.sin(age * 53 + 1);
        const { x, y, z } = stream.position;
        for (owed += dt * DROPS_PER_S; owed >= 1; owed--) {
          const turn = Math.random() * Math.PI * 2;
          const [vx, vz] = [Math.cos(turn) * 0.45, Math.sin(turn) * 0.45];
          drops.emit(DROP, x, y - stream.scaling.y / 2, z, vx, vz, 1);
        }
      }
      runs = false;
      drops.update(dt);
    },
    dispose() {
      stream.dispose();
      material.dispose();
      drops.mesh.dispose();
      drops.material.dispose();
    },
  };
}
