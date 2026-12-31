// Solve a two-bone reach in the captured elbow plane. Steering controls the wrist as well.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { BONE } from './people-bones';
const PALM_SHARE = 0.24;
export interface HandTarget {
  /** The target is a wrist with this orientation, otherwise the palm may follow the clip. */
  grip?: Quaternion;
  x: number;
  y: number;
  z: number;
  left: boolean;
  weight: number;
  /** The hand itself must be there: the forearm turns on the way, so it is aimed twice. */
  exact?: boolean;
}

// A pose is written synchronously one joint at a time. No per-limb allocations.
const contact = new Vector3(),
  a = new Vector3(),
  b = new Vector3(),
  c = new Vector3();
const upper = new Vector3(),
  lower = new Vector3(),
  axis = new Vector3(),
  pole = new Vector3();
const next = new Vector3(),
  end = new Vector3(),
  delta = new Vector3();
const rotation = new Quaternion(),
  joint = new Quaternion();

function writeTurn(turn: Float64Array, i: number, q: Quaternion) {
  turn[i] = q.x;
  turn[i + 1] = q.y;
  turn[i + 2] = q.z;
  turn[i + 3] = q.w;
}

export function handleContact(
  target: HandTarget,
  scale: number,
  place: Float64Array,
  turn: Float64Array,
) {
  aimHand(target, scale, place, turn);
  if (target.exact) aimHand(target, scale, place, turn);
}

function aimHand(target: HandTarget, scale: number, place: Float64Array, turn: Float64Array) {
  const arm = target.left ? BONE.upperarm_l : BONE.upperarm_r;
  contact.set(target.x, target.y, target.z).scaleInPlace(1 / scale);
  if (!target.grip) {
    Vector3.FromArrayToRef(place, 3 * (arm + 2), c);
    Vector3.FromArrayToRef(place, 3 * (arm + 1), b);
    contact.subtractInPlace(c.subtractInPlace(b).scaleInPlace(PALM_SHARE));
  }
  reach(arm, contact, target.weight, place, turn);
  if (!target.grip) return;
  if (target.exact && target.weight < 1) {
    // The wrist turns as gently as the arm comes.
    Quaternion.FromArrayToRef(turn, (arm + 2) * 4, joint);
    Quaternion.SlerpToRef(joint, target.grip, target.weight, rotation);
    writeTurn(turn, (arm + 2) * 4, rotation);
  } else writeTurn(turn, (arm + 2) * 4, target.grip);
}

function align(turn: Float64Array, j: number, before: Vector3, after: Vector3) {
  Quaternion.FromUnitVectorsToRef(before.normalize(), after.normalize(), rotation);
  Quaternion.FromArrayToRef(turn, 4 * j, joint);
  rotation.multiplyToRef(joint, rotation);
  writeTurn(turn, 4 * j, rotation);
}

export function reach(
  arm: number,
  wrist: Vector3,
  weight: number,
  place: Float64Array,
  turn: Float64Array,
) {
  Vector3.FromArrayToRef(place, 3 * arm, a);
  Vector3.FromArrayToRef(place, 3 * (arm + 1), b);
  Vector3.FromArrayToRef(place, 3 * (arm + 2), c);
  b.subtractToRef(a, upper);
  c.subtractToRef(b, lower);
  Vector3.LerpToRef(c, wrist, weight, axis);
  axis.subtractInPlace(a);
  const l = upper.length(),
    r = lower.length();
  const d = Math.min(l + r - 0.0001, Math.max(Math.abs(l - r) + 0.0001, axis.length()));
  axis.normalize();
  axis.scaleToRef(Vector3.Dot(upper, axis), delta);
  upper.subtractToRef(delta, pole).normalize();
  const along = (l * l - r * r + d * d) / (2 * d);
  axis.scaleToRef(along, delta);
  a.addToRef(delta, next);
  next.addInPlace(pole.scaleInPlace(Math.sqrt(Math.max(0, l * l - along * along))));
  axis.scaleToRef(d, delta);
  a.addToRef(delta, end);
  align(turn, arm, upper, next.subtractToRef(a, delta));
  align(turn, arm + 1, lower, end.subtractToRef(next, delta));
  const i = 3 * (arm + 1);
  place[i] = next.x;
  place[i + 1] = next.y;
  place[i + 2] = next.z;
  place[i + 3] = end.x;
  place[i + 4] = end.y;
  place[i + 5] = end.z;
}
