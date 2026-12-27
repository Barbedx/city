// Read the transforms already prepared for the body draw. Traffic has no Mesh of its own.
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { CAR_FLOATS, DENT_OFFSET, LOOK_OFFSET } from '../../traffic/car-instances';
import { CAR_CABINS, trafficDriverId, bodyDriverId } from '../../traffic/car-cabin';
import type { CarBody, CarList, CarDrivers } from '../../traffic/car-renderer';

export const CABIN_RANGE_M = 12;
// The passenger sample can be a tick behind traffic on slow frames.
const RIDING_TOLERANCE_M = 2;
const DOOR_AT = 3;

export function carDrivers(
  lists: Set<CarList>,
  bodies: Set<CarBody>,
  lean: boolean,
  aboard: () => { x: number; y: number; z: number } | null,
): CarDrivers {
  const world = new Matrix(),
    tilt = new Matrix();
  return (eye, visit) => {
    const cabin = aboard();
    if (lean && !cabin) return;
    const origin = lean && cabin ? cabin : eye;
    const radius = lean ? RIDING_TOLERANCE_M : CABIN_RANGE_M;
    const near = (m: ArrayLike<number>, i = 0) => {
      const x = m[i + 12]! - origin.x,
        y = m[i + 13]! - origin.y,
        z = m[i + 14]! - origin.z;
      return x * x + y * y + z * z < radius * radius;
    };
    for (const list of lists) {
      const { data, count, spec } = list;
      const seat = CAR_CABINS[spec.id];
      if (!seat) continue;
      for (let i = 0; i < count * CAR_FLOATS; i += CAR_FLOATS) {
        if (data[i + LOOK_OFFSET + 3]! % 2 !== 1 || !near(data, i)) continue;
        Matrix.FromArrayToRef(data, i, world);
        visit(
          trafficDriverId(data[i + DENT_OFFSET + 3]! - 1),
          world,
          seat,
          data[i + LOOK_OFFSET + 2]!,
          spec.id.startsWith('police-'),
        );
      }
    }
    for (const car of bodies) {
      car.seatTravel = 0;
      const { model, mesh, lights, look, lean: body } = car;
      const seat = CAR_CABINS[model];
      if (!seat || !lights || !mesh.isEnabled() || body[DOOR_AT]) continue;
      const m = mesh.computeWorldMatrix();
      if (!near(m.m)) continue;
      // The chassis leans independently of the wheel transform. Match the
      // vertex shader, including its 35 cm roll centre.
      const pitch = body[0]!,
        roll = body[1]!,
        lift = body[2]!,
        h = 0.35 - lift;
      Matrix.FromValuesToRef(
        1 - roll * roll,
        roll,
        -pitch * roll,
        0,
        -roll,
        1,
        -pitch,
        0,
        -pitch * roll,
        pitch,
        1 - pitch * pitch,
        0,
        h * roll,
        lift,
        h * pitch,
        1,
        tilt,
      );
      tilt.multiplyToRef(m, world);
      visit(bodyDriverId(mesh.uniqueId), world, seat, look[2]!, model.startsWith('police-'), car);
    }
  };
}
