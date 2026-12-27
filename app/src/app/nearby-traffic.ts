import type { NearbyCars } from '../camera/traffic-view';
import type { LitCar } from '../render/city/night/car-lights';
import type { Session } from './session';

// The scheduled buses and the traffic pool are separate. Check buses first so a crowded
// crossing cannot fill the walking camera's short list before it sees the tallest vehicles.
export function nearbyTraffic(s: Session): NearbyCars {
  return (x, z, radius, visit) => {
    s.buses?.forEachNearbyBus(x, z, radius, visit);
    s.traffic?.forEachNearbyCar(x, z, radius, visit);
  };
}

/** The beam and wet-road passes both use this same bounded traffic list. */
export function vehicleLights(nearby: NearbyCars) {
  const other: LitCar = { x: 0, y: 0, z: 0, yaw: 0, length: 0, width: 0 };
  return (x: number, z: number, radius: number, visit: (car: Readonly<LitCar>) => void) => {
    nearby(x, z, radius, ({ to, length, width, wrecked }) => {
      if (wrecked) return;
      // A pose may also carry road or frame state. Copy only light inputs.
      other.x = to.x;
      other.y = to.y;
      other.z = to.z;
      other.yaw = to.yaw;
      other.length = length;
      other.width = width;
      visit(other);
    });
  };
}
