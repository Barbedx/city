// Cut for elderMan in rest metres. The skirt hangs from the hips, the stole follows the chest.
import { REGION } from '../../../src/render/avatars/crowd-format';
import { BONE } from '../../../src/render/avatars/people-bones';
import { rigid, between, grid, join, ring, smooth, tube, type Vec3 } from './mesh-kit';

export function vestments(columns: number) {
  const skin = (p: Vec3) => between(BONE.pelvis, BONE.spine_03, smooth(0.9, 1.27, p[1]));
  const gold = { skin, region: REGION.prop };
  const cloth = { skin, region: REGION.outer };
  const fold = (y: number, width: number, depth: number) =>
    ring([0, y, 0.015], width, depth, columns).map((p, i): Vec3 => {
      const f = i % 2 ? 1 : 1.06;
      return [p[0] * f, p[1], p[2] * f];
    });
  const hem = fold(0.18, 0.317, 0.251);
  const waist = fold(0.94, 0.224, 0.18);
  const collar = fold(1.438, 0.1, 0.098);
  const stole = (x: number) =>
    grid(
      [
        [1.426, 0.129],
        [1.37, 0.217],
        [1.25, 0.237],
        [0.94, 0.213],
        [0.2, 0.289],
      ].map(([y, z]) => [
        [x - 0.036, y!, z!],
        [x + 0.036, y!, z!],
      ]),
      false,
      gold,
    );
  const bar = (a: Vec3, b: Vec3) =>
    tube([a, b], [0.013, 0.013], 6, { skin, region: REGION.propTrim });
  const beard = grid(
    [
      ring([0, 1.533, 0.105], 0.067, 0.033, columns),
      ring([0, 1.495, 0.132], 0.062, 0.046, columns),
      ring([0, 1.432, 0.153], 0.048, 0.044, columns),
      ring([0, 1.373, 0.189], 0.014, 0.016, columns),
      ring([0, 1.365, 0.192], 0.002, 0.002, columns),
    ],
    true,
    { skin: rigid(BONE.head), region: REGION.hair },
  );
  return join(
    beard,
    grid([fold(1.456, 0.076, 0.078), collar], true, gold),
    grid([collar, fold(1.37, 0.256, 0.183), fold(1.25, 0.256, 0.205), waist, hem], true, cloth),
    grid([hem, fold(0.139, 0.321, 0.255)], true, gold),
    stole(-0.039),
    stole(0.039),
    ...[1.255, 0.97, 0.7, 0.43].flatMap(y => {
      const z = y > 1 ? 0.255 : 0.231 + (0.94 - y) * 0.102;
      return [
        bar([0, y + 0.064, z], [0, y - 0.084, z + 0.01]),
        bar([-0.056, y + 0.012, z], [0.056, y + 0.012, z]),
      ];
    }),
  );
}
