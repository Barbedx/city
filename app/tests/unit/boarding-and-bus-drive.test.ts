import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { Buses, BusTarget } from '../../src/app/buses';
import { roadBoardingTarget } from '../../src/app/road-boarding-target';
import type { Session } from '../../src/app/session';
import type { FleetCar } from '../../src/drive/car-fleet';
import { driveBusRoute } from '../../src/bus/drive-route';
import { SHAPES } from '../../src/bus/seats';
import { createLine } from '../../src/bus/timetable';
import { boardsAsPassenger, closestVehicle } from '../../src/drive/boarding-choice';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { createDriveMode } from '../../src/drive/drive';
import { handlingOf } from '../../src/drive/handling';

test('boarding side is relative to the direction of the vehicle', () => {
  expect(boardsAsPassenger({ x: 0, z: 0, yaw: 0 }, { x: 2, z: 0 })).toBe(true);
  expect(boardsAsPassenger({ x: 0, z: 0, yaw: 0 }, { x: -2, z: 0 })).toBe(false);
  expect(boardsAsPassenger({ x: 0, z: 0, yaw: 0 }, { x: 0, z: -7 })).toBe(false);
  expect(boardsAsPassenger({ x: 10, z: 10, yaw: Math.PI / 2 }, { x: 10, z: 8 })).toBe(true);
  expect(boardsAsPassenger({ x: 10, z: 10, yaw: Math.PI / 2 }, { x: 10, z: 12 })).toBe(false);
  expect(closestVehicle({ id: 'bus', dist: 1 }, { id: 'car', dist: 0.7 })?.id).toBe('car');
});

test('a parked player car within reach takes priority over a closer route bus', () => {
  const bus = { dist: 0.5, pose: { x: 0, z: 0, yaw: 0 } } as BusTarget;
  const buses = { nearest: () => bus } as unknown as Buses;
  const own = { id: 5, x: 4.5, y: 0, z: 0, yaw: 0, kind: 'sedan', paint: 0 } as FleetCar;
  const session = {
    onFoot: () => true,
    stationPatrols: [],
    walker: { get: () => ({ x: 1.75, z: 0 }), riding: () => false, aloft: () => false },
    fleet: { list: () => [own], nearest: () => ({ car: own, dist: 1.86 }) },
    collision: { nearestParkedCar: () => null },
  } as unknown as Session;
  expect(roadBoardingTarget(session, buses, null)).toMatchObject({ type: 'bus', passenger: true });
  expect(roadBoardingTarget(session, buses, own)).toMatchObject({
    type: 'car',
    car: { id: 5 },
    passenger: false,
  });
  own.x = 12;
  session.fleet!.nearest = () => null;
  expect(roadBoardingTarget(session, buses, own)).toMatchObject({ type: 'bus' });
});

const surface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: {
    x0: -150,
    z0: -150,
    cell: 300,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  },
  buildings: [],
};

test('a route bus stops for a physical obstacle and only opens its doors at the stop', () => {
  const dt = 1 / 60;
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const collision = createCityCollision(surface);
    const motor = createDriveMode(scene, surface, collision, undefined, null, { hud: false });
    const { length, width } = SHAPES.city;
    motor.setHandling(handlingOf('route-bus-city'));
    motor.setLongBody(length, width);
    motor.place(0, 0, 0);
    motor.setActive(true);
    const line = createLine({
      id: 'test',
      name: 'Test route',
      number: '1',
      kind: 'city',
      fare: 10,
      points: [
        [0, 0, 9],
        [0, -80, 9],
        [20, -80, 9],
        [20, 0, 9],
      ],
      stops: [
        { stop: 'first', s: 0, towards: 'end', terminal: false },
        { stop: 'end', s: 58, towards: 'first', terminal: false },
      ],
    });
    const route = driveBusRoute(line, line.state(0, 15.9), motor);
    collision.setSolid(-1, boxFromPose(0, -20, 0, 1.1, 3));
    for (let i = 0; i < 600; i++) route.step(dt, false);
    expect(motor.pose().z).toBeLessThan(-6);
    expect(motor.pose().z).toBeGreaterThan(-15);
    expect(route.state().doors).toBe(0);
    collision.removeSolid(-1);
    for (let i = 0; i < 900 && route.state().doors < 0.95; i++) route.step(dt, false);
    expect(route.state().doors).toBeGreaterThan(0.9);
    expect(Math.abs(motor.pose().z + 58)).toBeLessThan(1.4);
    expect(Math.abs(motor.pose().speed)).toBeLessThan(0.6);
    motor.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
