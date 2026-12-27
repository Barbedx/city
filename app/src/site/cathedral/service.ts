import type { Scene } from '@babylonjs/core/scene';
import { REGION } from '../../render/avatars/crowd-format';
import { pray } from '../../render/avatars/devotion';
import { createFigures, type Cast } from '../police/figures';
import { SERVICE } from './congregation';
import { toWorld, yawOf } from './plan';

const priest: Cast = {
  officer: false,
  seed: 44,
  worship: true,
  shape: 'elderMan',
  dress(outfit) {
    outfit.parts = ['head', 'crop', 'longsleeve', 'jeans', 'loafers', 'vestments'];
    outfit.stoop = 0.05;
    outfit.pattern = 0;
    const colors = outfit.palette;
    colors[REGION.hair] = 0x998676;
    colors[REGION.shirt] = colors[REGION.outer] = 0x573458;
    colors[REGION.pants] = colors[REGION.shoes] = 0x241f29;
    colors[REGION.prop] = 0xf2c568;
    colors[REGION.propTrim] = 0x8c3432;
  },
  gesture(pose, h) {
    // Reading, blessing the assembly, then making the sign of the cross.
    const t = pose.timeS % 18;
    if (t > 14) return pray(pose, h, t - 14);
    const lift = Math.max(0, Math.min(1, t - 5, 12 - t));
    pose.lookPitch = 0.18 * (1 - lift);
    pose.lookYaw = 0.18 * Math.sin(t * 0.65);
    pose.target = {
      left: false,
      weight: Math.min(1, t, 14 - t),
      x: h * (-0.064 + 0.09 * lift * Math.sin(2.5 * t)),
      y: h * (0.67 + lift * (0.19 + 0.066 * Math.cos(2 * t))),
      z: h * 0.211,
    };
    pose.secondTarget = {
      left: true,
      weight: Math.min(1, t, 14 - t),
      x: h * 0.051,
      y: h * 0.68,
      z: h * 0.168,
    };
  },
};

export async function createService(scene: Scene, elapsed?: () => number) {
  const cast = SERVICE.map(({ shape }, i): Cast =>
    i === 0
      ? priest
      : {
          officer: false,
          seed: 37 + i * 13,
          worship: true,
          shape,
          gesture(pose, h) {
            pose.lookYaw = 0;
            pray(pose, h, pose.timeS % (17 + i * 1.33));
          },
        },
  );
  const figures = await createFigures(scene, cast, {
    name: 'cathedral',
    detail: true,
    elapsed,
    toWorld,
    yawOf,
  });

  const front = SERVICE[0]!;
  figures.list.forEach((figure, i) => {
    const { u, v } = SERVICE[i]!;
    figure.u = u;
    figure.v = v;
    if (i === 0) figure.face(-1, 0.12);
    else figure.face(front.u - u, front.v - v);
  });
  let time = 0;
  return {
    meshes: figures.meshes,

    step(dt: number, y: number) {
      time += dt;
      if (time < 1 / 30) return;

      figures.frame(time, y);
      time = 0;
    },
    dispose: figures.dispose,
  };
}
