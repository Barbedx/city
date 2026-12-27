import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { rotate } from '../../src/render/avatars/crowd-math';
import type { CrowdData } from '../../src/render/avatars/crowd-data';
import {
  BOX_MIN,
  BOX_SIZE,
  POSITION_STEPS,
  VERTEX_WORDS,
} from '../../src/render/avatars/crowd-format';
import { BONE } from '../../src/render/avatars/people-bones';

function skinned(rows: Float32Array, bone: number, p: Vector3) {
  const out: number[] = [];
  const i = bone * 8;
  rotate(rows, i, p.x, p.y, p.z, out, 0);
  return Vector3.FromArray(out)
    .scale(rows[i + 7]!)
    .add(Vector3.FromArray(rows, i + 4));
}

// Measure on the hand. A forearm extension cannot detect the wrist turning
// away from the rim or a hand pointing into the centre of the wheel.
export function palm(rows: Float32Array, rig: Float32Array, hand: number) {
  const hip = rig[BONE.pelvis * 3 + 1]!;
  const centre = new Vector3(hand === BONE.hand_l ? -0.004 : 0.004, -0.071, 0.074).scaleInPlace(
    hip,
  );
  return skinned(rows, hand, centre.addInPlace(Vector3.FromArray(rig, hand * 3)));
}

/** Fully weighted fingertip vertices from the shipped model, in rest space. */
export function fingertips(data: CrowdData, rig: Float32Array, hand: number) {
  const { first, count } = data.manifest.shapes[0]!.parts.hands![0]!;
  const wrist = Vector3.FromArray(rig, hand * 3);
  const points: Vector3[] = [];
  let reach = 0;
  for (const v of new Set(data.indices.subarray(first, first + count))) {
    const k = v * VERTEX_WORDS;
    const a = data.vertices[k]!,
      b = data.vertices[k + 1]!,
      c = data.vertices[k + 2]!;
    if ((c & 31) !== hand || ((c >>> 20) & 63) !== 63) continue;
    const p = new Vector3(a & 65535, a >>> 16, b & 65535)
      .scaleInPlace(BOX_SIZE / POSITION_STEPS)
      .addInPlaceFromFloats(...BOX_MIN);
    reach = Math.max(reach, Vector3.Distance(p, wrist));
    points.push(p);
  }
  const tips = points.filter(p => Vector3.Distance(p, wrist) > reach * 0.82);
  return (rows: Float32Array) => tips.map(p => skinned(rows, hand, p));
}
