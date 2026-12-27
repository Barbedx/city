import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createPlayerCamera } from '../../src/camera/player-camera';
import { passengerFigurePose, seatWorldPose } from '../../src/friends/car-key';
import { CAR_CABINS } from '../../src/traffic/car-cabin';
import { carDimensions } from '../../src/traffic/car-model';

test('a Samara passenger sees from the seat after traffic moves, without losing the free look', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  const view = createPlayerCamera(scene);
  const dims = carDimensions('hatchback', 'samara');
  try {
    view.camera.rotation.y = 0.56;
    for (let i = 0; i < 60; i++) {
      const car = { x: 22 - 0.21 * i, y: 3, z: -2, yaw: Math.PI / 2 };
      const seat = passengerFigurePose(car, 1, dims, 'samara');
      view.setPassengerSeat(seat);
      const p = view.camera.position;
      expect(p.x - car.x).toBeCloseTo(0.052);
      expect(p.z - car.z).toBeCloseTo(-0.306);
      expect(p.y - car.y).toBeCloseTo(1.038);
      expect(view.camera.rotation.y).toBe(0.56);
    }
    view.setPassengerSeat(null);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('both rear places use the same second row and face the same way as the driver', () => {
  const car = { x: 6, y: 3, z: -12, yaw: 0 },
    dims = carDimensions('sedan', 'jetta');
  const a = seatWorldPose(car, 2, dims, 'jetta'),
    b = seatWorldPose(car, 3, dims, 'jetta');
  expect(a.z).toBeCloseTo(car.z + CAR_CABINS.jetta!.rear!);
  expect(a.z).toBe(b.z);
  expect(a.x - car.x).toBeCloseTo(car.x - b.x);
  expect(a.x).toBeLessThan(b.x);
  expect(a.y).toBe(b.y);
  expect(a.yaw).toBe(car.yaw);
});
