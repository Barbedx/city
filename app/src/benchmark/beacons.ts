import { Constants } from '@babylonjs/core/Engines/constants';
import type { Scene } from '@babylonjs/core/scene';
import { createPuffs, type PuffLook } from '../drive/puffs';
import { lightbarZ } from '../police/lightbar';
import { activeLamp, type PoliceCar } from '../police/police-car-mesh';

// Two concentric camera-facing discs per light, depth tested by the street.
// Replace the whole ring each frame: never trail a flash behind a moving car.
export function beacons(scene: Scene, cars: PoliceCar[]) {
  const halos = createPuffs(scene, 'chase/beacons', 4 * cars.length);
  halos.material.alphaMode = Constants.ALPHA_ADD;
  const layers = (
    [
      [1, 0.026, 0.01],
      [0.04, 0.26, 1],
    ] as const
  ).map(color =>
    [0.31, 0.86].map((radius, i): PuffLook => ({
      color,
      lifeS: 1,
      fromM: radius,
      toM: radius,
      riseMps: 0,
      alpha: i ? 0.26 : 0.94,
    })),
  );
  return {
    update(t: number) {
      cars.forEach(({ mesh, spec, flash }, i) => {
        const time = t + i * 0.12;
        flash(time);
        const { x, y, z } = mesh.position,
          c = Math.cos(mesh.rotation.y),
          s = Math.sin(mesh.rotation.y);
        const rear = lightbarZ(spec.id);
        layers.forEach((discs, j) => {
          const side = j ? 0.3 : -0.3;
          const light = activeLamp(time) === j ? 1 : 0.06;
          for (const look of discs)
            halos.emit(
              look,
              x + side * c + rear * s,
              y + spec.height + 0.13 - look.fromM,
              z + rear * c - side * s,
              0,
              0,
              light,
            );
        });
      });
      halos.update(0);
    },
    dispose() {
      halos.mesh.dispose();
      halos.material.dispose();
    },
  };
}
