import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TRACK_M, type Tank } from '../../army/armour';
import { boxMesh } from '../bus-parts';
import { paint, sides } from './paint';

const HALF_M = 2.65;
const R_M = 0.454;
const ARC_M = Math.PI * R_M;
const LAP_M = HALF_M * 4 + ARC_M * 2;
const LINKS = 64;
const LINK_M = LAP_M / LINKS;
const MATRIX = 16;
const REFRESH_S = 1 / 25;

/** Two continuous chains in one instanced draw. Bottom links travel towards
 * the back of the hull and the links on top return towards the bow. */
export function belt(data: Float32Array, index: number, side: number, travelM: number) {
  for (let i = 0; i < LINKS; i++) {
    const d = (((i * LINK_M + travelM) % LAP_M) + LAP_M) % LAP_M;
    const top = d >= LAP_M / 2;
    const progress = top ? d - LAP_M / 2 : d;
    const straight = progress < 2 * HALF_M;
    const angle = straight ? 0 : (progress - 2 * HALF_M) / R_M;
    const sn = Math.sin(angle) * (top ? -1 : 1),
      cs = Math.cos(angle) * (top ? -1 : 1);
    const z = straight ? (progress - HALF_M) * (top ? -1 : 1) : (top ? -HALF_M : HALF_M) + sn * R_M;
    const at = (index + i) * MATRIX;
    data[at] = 1;
    data[at + 5] = cs;
    data[at + 6] = -sn;
    data[at + 9] = sn;
    data[at + 10] = cs;
    data[at + 12] = side * TRACK_M;
    data[at + 13] = 0.518 - cs * R_M;
    data[at + 14] = z;
    data[at + 15] = 1;
  }
}

export function createTracks(hull: Mesh) {
  const chain = boxMesh(hull.getScene(), 'army/tracks', [
    [paint.steel, 0.574, 0.077, LINK_M * 0.932, 0, 0, 0],
    [paint.rubber, 0.378, 0.047, LINK_M * 0.709, 0, -0.034, 0],
    [paint.edge, 0.589, 0.05, 0.037, 0, -0.022, LINK_M * 0.396],
  ]);
  chain.parent = hull;
  const data = new Float32Array(LINKS * MATRIX * 2);
  sides.forEach((s, i) => belt(data, i * LINKS, s, 0));
  chain.thinInstanceSetBuffer('matrix', data, MATRIX, false);
  let wait = 0,
    left = 0,
    right = 0;
  return (dt: number, t: Tank, animate: boolean) => {
    if (!animate || (wait -= dt) > 0 || (t.leftM === left && t.rightM === right)) return;
    left = t.leftM;
    right = t.rightM;
    wait = REFRESH_S;
    belt(data, 0, -1, left);
    belt(data, LINKS, 1, right);
    chain.thinInstanceBufferUpdated('matrix');
  };
}
