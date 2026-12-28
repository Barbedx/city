// A bevelled housing inside the windscreen. The glass drawn over it for a
// driver shares its plane even when the chassis moves on the suspension.
import { CAR_CABINS } from '../../traffic/car-cabin';
import type { Fittings, Point } from './car-fittings';
import type { Mirror } from './mirror-fit';

// Distance from the eye and height of the stalk above the mirror centre,
// in millimetres. Measured on the inner side of each sloping windscreen.
// prettier-ignore
const MOUNTS:Readonly<Record<string, readonly [number,number]>>={
  'cabriolet': [420,72],
  'enyaq': [298,59],
  'hero/cybertruck': [385,51],
  'hero/sedan': [314,64],
  'inster': [435,64],
  'jetta': [367,58],
  'jimny': [532,133],
  'microlino': [486,67],
  'nexia': [359,68],
  'octavia-combi': [341,62],
  'octavia': [394,60],
  'passat-b3': [342,62],
  'police-corolla': [375,57],
  'police-duster': [481,89],
  'samara': [383,64],
  'smart': [363,69],
  'tavria': [346,93],
  'vaz2101': [530,73],
  'vaz2104': [592,86],
  'vaz2107': [548,66],
};

export function centreMirror(model: string): Mirror | undefined {
  const cab = CAR_CABINS[model];
  const mount = MOUNTS[model];
  if (!cab || !mount) return;
  const distance = mount[0] / 1000;
  return {
    x: Math.min(0, distance * 0.68 - cab.x),
    y: cab.eye + distance * 0.245,
    z: cab.z - distance,
    halfWidth: 0.108,
    halfHeight: 0.032,
    rake: 0.29,
    slope: 0.07,
    square: 0.87,
    side: 0,
    yaw: 0,
    down: 0.049,
    horizontal: 0.773,
    left: 0,
    bottom: 0,
    width: 288,
    height: 88,
  };
}
const EDGE = 0x262a30;
const BACK = 0x14171c;
const OUTLINE = [
  [-0.94, -1],
  [0.94, -1],
  [1, -0.77],
  [1, 0.77],
  [0.94, 1],
  [-0.94, 1],
  [-1, 0.77],
  [-1, -0.77],
] as const;

export function cabinMirror(mesh: Fittings, model: string) {
  const lens = centreMirror(model);
  if (!lens) return;
  const { x, y, z, halfWidth, halfHeight, rake, slope } = lens;
  const stalk = MOUNTS[model]![1] / 1000;
  const ring = (extra: number, d: number) =>
    OUTLINE.map(([u, v]): Point => {
      const dx = (halfWidth + extra) * u,
        dy = (halfHeight + extra) * v;
      return [x + dx, y + dy, z + d + dx * rake + dy * slope];
    });
  const mirror = ring(0, -0.002);
  const trim = ring(0.006, 0);
  const back = ring(0.003, -0.017);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    mesh.face('interior', EDGE, mirror[i]!, trim[i]!, trim[j]!, mirror[j]!);
    mesh.face('interior', BACK, trim[i]!, back[i]!, back[j]!, trim[j]!);
    if (i > 0 && i < 7) {
      mesh.face('chrome', 0x909795, mirror[0]!, mirror[i]!, mirror[j]!);
      mesh.face('interior', BACK, back[0]!, back[j]!, back[i]!);
    }
  }
  mesh.box('interior', EDGE, x, y + (stalk + 0.021) / 2, z - 0.009, 0.021, stalk - 0.021, 0.014);
  mesh.box('interior', BACK, x, y + stalk - 0.009, z - 0.014, 0.045, 0.02, 0.018);
}
