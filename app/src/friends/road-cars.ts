import { boxContact, createContact } from '../destruction/box-contact';
import { boxFromPose } from '../drive/city-collision';
import type { ImpactPose } from '../drive/impact-geometry';
import { hitWall, worldVelocity, type VehicleState } from '../drive/vehicle-dynamics';
import type { WalkingVehicle } from '../drive/city-collision';

export type RoomRoadCar = WalkingVehicle & { vx: number; vz: number };

export function createRoomCarContacts() {
  const contact = createContact();
  const velocity = { x: 0, z: 0 };
  return (
    at: Omit<ImpactPose, 'yaw'>,
    height: number,
    width: number,
    length: number,
    car: VehicleState,
    dt: number,
    others: readonly RoomRoadCar[],
  ): void => {
    const box = boxFromPose(at.x, at.z, car.yaw, length / 2, width / 2);
    for (const other of others) {
      const { to } = other;
      if (at.y >= to.y + other.height || at.y + height <= to.y) continue;
      if (Math.hypot(at.x - to.x, at.z - to.z) > length + other.length) continue;
      const theirBox = boxFromPose(to.x, to.z, to.yaw, other.length / 2, other.width / 2);
      worldVelocity(car, velocity);
      if (!boxContact(box, theirBox, velocity.x - other.vx, velocity.z - other.vz, contact))
        continue;
      const { nx, nz, depth } = contact;
      box.cx = at.x += nx * depth;
      box.cz = at.z += nz * depth;
      // Each client resolves its own car. Use the other car's normal velocity so a parked
      // driver still feels an impact, and so a car can back away from a touching bumper.
      const into = other.vx * nx + other.vz * nz;
      const sin = Math.sin(car.yaw);
      const cos = Math.cos(car.yaw);
      const speed = (-nx * sin - nz * cos) * into;
      const slip = (nx * cos - nz * sin) * into;
      car.speed -= speed;
      car.slip -= slip;
      hitWall(car, nx, nz, dt);
      car.speed += speed;
      car.slip += slip;
    }
  };
}
