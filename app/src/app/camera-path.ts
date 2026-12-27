import type { NearbyCars } from '../camera/traffic-view';
import { createCameraPath, type CameraPath } from '../drive/camera-path';
import type { Session } from './session';

// The scheduled buses and the traffic pool are separate. Check buses first so a crowded
// crossing cannot fill the walking camera's short list before it sees the tallest vehicles.
export function cameraTraffic(s: Session): NearbyCars {
  return (x, z, radius, visit) => {
    s.buses?.forEachNearbyBus(x, z, radius, visit);
    s.traffic?.forEachNearbyCar(x, z, radius, visit);
  };
}

/** Follow whatever trees and unbroken fences have streamed in round the camera. */
export function cityCameraPath(s: Session): CameraPath {
  return createCameraPath(
    (x0, z0, x1, z1) => s.zp.treesInBox(x0, z0, x1, z1),
    (x, z, reach, visit) => s.destruction?.forEachThing(x, z, reach, visit),
    cameraTraffic(s),
  );
}
