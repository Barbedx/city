import { expect, test } from 'bun:test';
import { createVehicleState } from '../../src/drive/vehicle-dynamics';
import { createRoomCarContacts, type RoomRoadCar } from '../../src/friends/road-cars';

const size = { length: 4, width: 2, height: 1.5 };

test('each driver resolves the other car across the full bumper', () => {
  const resolve = createRoomCarContacts();
  for (const sign of [-1, 1]) {
    const mine = { x: 0, y: 0, z: sign * 1.8 };
    const other: RoomRoadCar = {
      ...size,
      to: { x: 0, y: 0, z: -sign * 1.8, yaw: sign > 0 ? Math.PI : 0 },
      vx: 0,
      vz: sign * 4,
    };
    const car = createVehicleState();
    car.yaw = sign > 0 ? 0 : Math.PI;
    car.speed = 4;
    resolve(mine, size.height, size.width, size.length, car, 1 / 60, [other]);
    expect(Math.abs(mine.z - other.to.z)).toBeCloseTo(4);
    expect(car.speed).toBeLessThan(0);
  }
});

test('a player driving on an overpass does not hit the car below', () => {
  const mine = { x: 0, y: 4, z: 0 };
  const other = { ...size, to: { x: 0, y: 0, z: 0, yaw: 0 }, vx: 0, vz: 0 };
  const car = createVehicleState();
  car.speed = 4;
  createRoomCarContacts()(mine, size.height, size.width, size.length, car, 1 / 60, [other]);
  expect(mine).toEqual({ x: 0, y: 4, z: 0 });
  expect(car.speed).toBe(4);
});
