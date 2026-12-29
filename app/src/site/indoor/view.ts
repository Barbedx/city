// While the player is inside, the cameras see the interior and the player's own body and nothing
// else: the town outside is neither drawn nor paid for.
import { Color4 } from '@babylonjs/core/Maths/math.color';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';

/** A layer bit above everything the town uses. */
const INSIDE = 0x20000000;
const BODY_MESHES = 'ped-crowd-player';
const CAMERA_STEP_M = 0.15;
/** Halvings of the last step at a wall: the camera stops within a millimetre of it. */
const CAMERA_HALVINGS = 8;

export type CameraClip = (target: Vector3, desired: Vector3) => Vector3;

/** The farthest free point on the way from the head back to the third-person camera. */
export const clipCameraBy =
  (room: (x: number, y: number, z: number, target: Vector3) => boolean): CameraClip =>
  (target, desired) => {
    const offset = desired.subtract(target);
    const count = Math.max(1, Math.ceil(offset.length() / CAMERA_STEP_M));
    const clear = (t: number): boolean =>
      room(target.x + offset.x * t, target.y + offset.y * t, target.z + offset.z * t, target);
    let free = 0;
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      if (clear(t)) {
        free = t;
        continue;
      }
      // Whole steps would jerk the view of a player who walks towards the wall or away from it.
      let wall = t;
      for (let n = 0; n < CAMERA_HALVINGS; n++) {
        const middle = (free + wall) / 2;
        if (clear(middle)) free = middle;
        else wall = middle;
      }
      break;
    }
    return target.add(offset.scale(free));
  };

export interface InsideView {
  restore(): void;
}

export function lookInside(
  scene: Scene,
  interior: readonly AbstractMesh[],
  background: readonly [number, number, number],
): InsideView {
  const clear = scene.clearColor.clone();
  const camera = scene.activeCamera;
  const mask = camera?.layerMask;
  const bodies = new Set<AbstractMesh>();
  for (const mesh of interior) mesh.setEnabled(true);
  const apply = (): void => {
    scene.clearColor = new Color4(...background, 1);
    for (const each of scene.cameras) each.layerMask = INSIDE;
    for (const mesh of interior) mesh.layerMask = INSIDE;
    for (const mesh of scene.meshes)
      if (mesh.name.startsWith(BODY_MESHES)) {
        mesh.layerMask |= INSIDE;
        bodies.add(mesh);
      }
  };
  apply();
  // Added after the town's own observers, so this has the last word each frame.
  const observer = scene.onBeforeRenderObservable.add(apply);
  return {
    restore() {
      scene.onBeforeRenderObservable.remove(observer);
      scene.clearColor = clear;
      if (camera && mask !== undefined) for (const each of scene.cameras) each.layerMask = mask;
      for (const mesh of bodies) mesh.layerMask &= ~INSIDE;
      for (const mesh of interior) mesh.setEnabled(false);
    },
  };
}
