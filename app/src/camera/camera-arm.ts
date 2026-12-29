import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { WallLimit } from '../drive/building-sweep';

const HIT_MARGIN_M = 0.2;
/** Keep the near plane clear even when looking almost parallel to a wall. */
const WALL_MARGIN_M = 0.23;
const RETURN_TIME_S = 0.105;
const HIDE_BODY_M = 0.55;
const SHOW_BODY_M = 0.68;

/** Camera position along the segment, stopped `HIT_MARGIN_M` before the first pickable hit. */
export function clearOfObstacles(scene: Scene, target: Vector3, desired: Vector3): Vector3 {
  const offset = desired.subtract(target);
  const length = offset.length();
  if (length < 1e-6) return target;
  const direction = offset.scale(1 / length);
  const ray = new Ray(target, direction, length);
  const hit = scene.pickWithRay(ray, mesh => mesh.isPickable && mesh.isEnabled());
  if (!hit?.hit) return desired;
  // A hit closer than the margin must not push the camera behind the pivot.
  const distance = Math.min(length, Math.max(0, hit.distance - HIT_MARGIN_M));
  return target.add(direction.scale(distance));
}

/** Retract immediately, damp only the return distance. Never interpolate positions across
 * a corner or feed an obstruction back into the player's steering direction. */
export function createCameraArm() {
  let walls: WallLimit | undefined;
  let reach = Infinity;
  let close = false;
  function clip(target: Vector3, desired: Vector3) {
    const share = walls?.(target, desired, WALL_MARGIN_M) ?? 1;
    return share < 1 ? Vector3.Lerp(target, desired, share) : desired;
  }
  return {
    setWalls(next: WallLimit | undefined) {
      walls = next;
      reach = Infinity;
    },
    reset() {
      reach = Infinity;
      close = false;
    },
    clip,
    follow(target: Vector3, desired: Vector3, dt: number) {
      const safe = clip(target, desired);
      const length = Vector3.Distance(target, safe);
      if (length <= reach) {
        reach = length;
        return safe;
      }
      reach = length - (length - reach) * Math.exp(-dt / RETURN_TIME_S);
      return Vector3.Lerp(target, safe, reach / length);
    },
    tooClose(target: Vector3, eye: Vector3) {
      close = Vector3.Distance(target, eye) < (close ? SHOW_BODY_M : HIDE_BODY_M);
      return close;
    },
  };
}
