import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createDriveMode, type DriveSurface } from '../../src/drive/drive';
import type { Chaser } from '../../src/police/pursuit';

export function pursuitDrive(
  car: Chaser,
  {
    wet,
    buildings = [],
  }: {
    wet?: (x: number, z: number) => boolean;
    buildings?: DriveSurface['buildings'];
  } = {},
) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const drive = createDriveMode(
    scene,
    {
      spawn: car,
      terrain: {
        x0: -200,
        z0: -200,
        cell: 400,
        n: 1,
        heights: [
          [0, 0],
          [0, 0],
        ],
      },
      buildings,
    },
    undefined,
    undefined,
    null,
    { hud: false, ...(wet && { canMove: (x: number, z: number) => !wet(x, z) }) },
  );
  drive.setActive(true);
  return {
    drive,
    [Symbol.dispose]() {
      drive.dispose();
      engine.dispose();
    },
  };
}
