import { expect, test } from 'bun:test';
import { stepBoat } from '../../src/drive/boat-motion';
import { createCarMotion } from '../../src/drive/car-motion';
import { tiltHelicopter, type HelicopterFlightState } from '../../src/drive/helicopter-flight';
import type { HelicopterModel } from '../../src/drive/helicopter-model';
import { createHelicopterRotors } from '../../src/drive/helicopter-rotors';
import { stepRide } from '../../src/drive/ride-motion';
import { easeProgress, followShare } from '../../src/game/motion';

const rates = [30, 60, 120];

test('animation blending holds on pause and follows elapsed time across a frame split', () => {
  expect(followShare(9, 0)).toBe(0);
  const half = followShare(9, 1 / 60);
  expect(half + (1 - half) * half).toBeCloseTo(followShare(9, 1 / 30), 10);
  expect([-1, 0, 0.25, 0.5, 0.75, 1, 2].map(easeProgress)).toEqual([
    0, 0, 0.15625, 0.5, 0.84375, 1, 1,
  ]);
});

test('the same bend at different frame rates keeps steering and suspension aligned', () => {
  const poses = rates.map(hz => {
    const car = createCarMotion(0.3, 2.5);
    for (let i = 0; i <= hz; i++) {
      const yaw = (0.5 * i) / hz;
      car.step(20 * (Math.cos(yaw) - 1), -20 * Math.sin(yaw), yaw, 1 / hz);
    }
    return car.state;
  });
  for (const pose of poses) {
    expect(pose.steer).toBeCloseTo(Math.atan(2.5 / 20), 4);
    expect(pose.roll).toBeLessThan(-0.02);
    expect(pose.roll).toBeCloseTo(poses[0]!.roll, 3);
    expect(pose.spin).toBeCloseTo(poses[0]!.spin, 3);
  }
});

for (const kind of ['bicycle', 'scooter'] as const) {
  test(kind + ' eases through a turn and changes direction without a speed jump', () => {
    const paths = rates.map(hz => {
      const state = { x: 0, z: 0, yaw: 0, speed: 0, steer: 0 };
      for (let i = 0; i < hz; i++)
        stepRide(kind, state, { throttle: 1, steer: 0.5, sprint: false }, 'asphalt', 0, 1 / hz);
      return state;
    });
    for (const state of paths) {
      expect(state.yaw).toBeLessThan(0);
      expect(state.yaw).toBeCloseTo(paths[0]!.yaw, 3);
      expect(state.x).toBeCloseTo(paths[0]!.x, 3);
      state.speed = 0.01;
      const back = { throttle: -1, steer: 0, sprint: false };
      stepRide(kind, state, back, 'asphalt', 0, 1 / 60);
      expect(state.speed).toBe(0);
      stepRide(kind, state, back, 'asphalt', 0, 1 / 60);
      expect(state.speed).toBeLessThan(0);
      expect(state.speed).toBeGreaterThan(-0.05);
    }
  });
}

test('stroke power follows blade contact across frame boundaries in either direction', () => {
  const water = () => 2;
  for (const direction of [1, -1]) {
    const paths = rates.map(hz => {
      const boat = { x: 0, z: 0, yaw: 0, speed: 0, stroke: 0.013 };
      for (let i = 0; i < 4 * hz; i++) stepBoat(boat, direction, 0.3, 1 / hz, water);
      return boat;
    });
    for (const path of paths) {
      const boat = { ...path };
      expect(boat.speed * direction).toBeGreaterThan(1);
      expect(boat.speed).toBeCloseTo(paths[0]!.speed, 3);
      expect(boat.x).toBeCloseTo(paths[0]!.x, 3);
      expect(boat.z).toBeCloseTo(paths[0]!.z, 3);
      for (let i = 0; i < 125; i++) stepBoat(boat, 0, 0, 1 / 60, water);
      expect(boat.stroke).toBe(0);
    }
  }
});

test('rotor spin-up and coast agree across frame rates and repair restores the blades', () => {
  const angles = rates.map(hz => {
    const rotor = { rotation: { y: 0 } };
    const blade = { visibility: 1 };
    const model = {
      mainRotor: rotor,
      tailRotor: { rotation: { x: 0 } },
      blades: [blade],
      discs: [],
    } as unknown as HelicopterModel;
    const rotors = createHelicopterRotors(model);
    for (let i = 0; i < 2 * hz; i++) rotors.update(1 / hz, true);
    expect(blade.visibility).toBeLessThan(0.5);
    for (let i = 0; i < hz; i++) rotors.update(1 / hz, false);
    const angle = rotor.rotation.y;
    rotors.reset();
    expect(rotor.rotation.y).toBe(0);
    expect(blade.visibility).toBe(1);
    return angle;
  });
  for (const angle of angles) expect(angle).toBeCloseTo(angles[0]!, 8);
});

test('accelerating in a right turn dips the nose and right skid until landing', () => {
  const state: HelicopterFlightState = {
    x: 0,
    y: 20,
    z: 0,
    yaw: -0.02,
    speed: 21,
    vy: 0,
    grounded: false,
    on: 'ground',
  };
  const rotation = { x: 0, z: 0 };
  tiltHelicopter(rotation, state, 20.8, 0, 1 / 60);
  expect(rotation.x).toBeLessThan(0);
  expect(rotation.z).toBeLessThan(0);
  state.grounded = true;
  tiltHelicopter(rotation, state, 21, state.yaw, 1 / 60);
  expect(rotation).toEqual({ x: 0, z: 0 });
});
