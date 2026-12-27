// Use the player's existing model and outfit when the camera can see through the
// windscreen. The walking pose, action queue and shadow must stay on the ground.
import type { Matrix } from '@babylonjs/core/Maths/math.vector';
import { driverPose, steerDriver, SEATED, type DriverPose, type Seat } from '../driver-pose';
import { createCrowdPose, writeCrowdPose, type CrowdRig } from './crowd-pose';
import type { CrowdRenderer } from './crowd-renderer';
import { hasClip } from './people-clips';

interface Model {
  rig: CrowdRig;
  renderer: CrowdRenderer;
}
export function createWheelFigure(
  figure: () => Model | null,
  scale: () => number,
  setInside: (inside: boolean) => void,
) {
  let inside = false;
  let driver: DriverPose | null = null;
  let shown: CrowdRenderer | null = null;
  return {
    drive(kind: Seat, world: Matrix, steer: number, cockpit = false): boolean {
      const model = figure();
      if (!model || !hasClip(model.rig.clips, SEATED)) return false;
      if (inside !== cockpit) setInside((inside = cockpit));
      const { rig, renderer } = model;
      const size = scale();
      if (!driver || driver.kind !== kind || driver.rig !== rig || driver.pose.scale !== size) {
        const pose = createCrowdPose();
        pose.scale = size;
        driver = driverPose(kind, rig, pose);
      }
      steerDriver(driver, world, steer, 0, performance.now() / 1000);
      writeCrowdPose(rig, driver.pose, renderer.rows, 0);
      renderer.uploadRows(0, 1);
      if (shown !== renderer) {
        renderer.shadows.setRows(0);
        renderer.mesh.setEnabled(true);
        shown = renderer;
      }
      return true;
    },
    get travel() {
      return driver?.travel ?? 0;
    },
    hide() {
      if (!shown) return;
      if (!shown.mesh.isDisposed()) shown.mesh.setEnabled(false);
      if (inside) setInside((inside = false));
      shown = null;
      driver = null;
    },
  };
}
