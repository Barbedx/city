import { nearbyTraffic } from './nearby-traffic';
import { createCameraPath, type CameraPath } from '../drive/camera-path';
import type { Session } from './session';

/** Follow whatever trees and unbroken fences have streamed in round the camera. */
export function cityCameraPath(s: Session): CameraPath {
  return createCameraPath(
    (x0, z0, x1, z1) => s.zp.treesInBox(x0, z0, x1, z1),
    (x, z, reach, visit) => s.destruction?.forEachThing(x, z, reach, visit),
    nearbyTraffic(s),
  );
}
