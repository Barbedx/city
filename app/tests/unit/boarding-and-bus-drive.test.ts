import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { drivenSize, rearTyre } from '../../src/app/driving';
import { busAxles, halfTrack } from '../../src/bus/ground';
import type { Buses, BusTarget } from '../../src/app/buses';
import { createCarPassenger } from '../../src/app/car-passenger';
import { roadBoardingTarget } from '../../src/app/road-boarding-target';
import type { Session } from '../../src/app/session';
import type { FleetCar } from '../../src/drive/car-fleet';
import { createDispatch } from '../../src/bus/dispatch';
import { driveBusRoute } from '../../src/bus/drive-route';
import { SHAPES } from '../../src/bus/seats';
import { createLine } from '../../src/bus/timetable';
import { boardsAsPassenger, closestVehicle } from '../../src/drive/boarding-choice';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { createDriveMode } from '../../src/drive/drive';
import { handlingOf } from '../../src/drive/handling';
import { createCityWalker } from '../../src/drive/onfoot';
import { createWaterField } from '../../src/drive/water-field';
import { setCarRenderer } from '../../src/traffic/car-renderer';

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

test('the passenger exits automatically next to the car once the requested stop completes', () => {
  const scene = {} as Scene;
  setCarRenderer(scene, { open: () => null, close() {}, addBody() {}, removeBody() {} });
  const collision = createCityCollision(surface);
  const water = createWaterField();
  const walker = createCityWalker(collision, water);
  const car = {
    index: 7,
    kind: 'hatchback',
    model: 'jimny',
    speed: 8,
    paint: 3,
    dist: 0,
    active: true,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
  } as const;
  let current = { ...car, x: 0, speed: 8 };
  const stopRequests: [number, boolean][] = [];
  const session = {
    scene,
    collision,
    water,
    walker,
    traffic: {
      snapshot: () => [current],
      setPassengerStop: (index: number, stopping: boolean) => stopRequests.push([index, stopping]),
    },
    onFoot: () => true,
    impacts: { kind: () => null },
    snapToWalker() {},
    input: { setLook() {}, getLook: () => ({ yaw: 0, pitch: 0 }) },
    playerCamera: {
      shown: 'first',
      setScene() {},
      setPassengerSeat() {},
      setHidden() {},
      setBodyVisible() {},
    },
  } as unknown as Session;
  const passenger = createCarPassenger(session);
  passenger.board({ ...car, source: 'traffic', info: car });
  passenger.leave();
  expect(stopRequests).toEqual([[7, true]]);
  expect(walker.riding()).toBe(true);
  current = { ...current, x: 20, speed: 0 };
  passenger.frame();
  expect(walker.riding()).toBe(false);
  expect(passenger.riding()).toBe(false);
  expect(walker.get().x).toBeGreaterThan(21);
  expect(stopRequests).toEqual([
    [7, true],
    [7, false],
  ]);
});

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
      signals: [],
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
    const route = createDispatch([{ ...line, buses: 1 }], {
      riding: () => false,
      move: (_, pose, state) => driveBusRoute(motor, line.path, length, pose, state),
    });
    let time = 15.9;
    const step = () => route.update((time += dt), motor.pose(), [], null, null);
    const bus = step()[0]!;
    collision.setSolid(-1, boxFromPose(0, -20, 0, 1.1, 3));
    for (let i = 0; i < 600; i++) step();
    expect(motor.pose().z).toBeLessThan(-6);
    expect(motor.pose().z).toBeGreaterThan(-15);
    expect(bus.state.doors).toBe(0);
    collision.removeSolid(-1);
    for (let i = 0; i < 900 && bus.state.doors < 0.95; i++) step();
    expect(bus.state.doors).toBeGreaterThan(0.9);
    expect(Math.abs(motor.pose().z + 58)).toBeLessThan(1.4);
    expect(Math.abs(motor.pose().speed)).toBeLessThan(0.6);
    motor.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

for (const kind of ['city', 'intercity'] as const) {
  test(`taking over the ${kind} bus preserves the body and rear axle for the camera, collisions and tyre marks`, () => {
    const model = 'route-bus-' + kind;
    const session = { drivenCar: { model, kind: 'van' } } as Session;
    const { length, width, height } = SHAPES[kind];
    expect(drivenSize(session)).toEqual({ length, width, height });
    const rear = rearTyre(session, 'van', model);
    expect(rear.x).toBeCloseTo(halfTrack(width));
    expect(rear.z).toBeCloseTo(busAxles(length)[1]);
    expect(rear.width).toBeCloseTo(0.32);
  });
}
