import { expect, test } from 'bun:test';
import type { CityCollision } from '../../src/drive/city-collision';
import { shareStreet } from '../../src/friends/street';
import { roomTime, roomWord } from '../../src/net/room-time';
import { readToRoom, type Player } from '../../src/net/protocol';
import { readStreet, STREET_CARS, STREET_PEOPLE, type Street } from '../../src/net/street';
import type { PedestrianSurface } from '../../src/render/pedestrian-network';
import { createPedestrianSim } from '../../src/render/pedestrian-sim';
import { createTrafficPath } from '../../src/traffic/traffic-path';
import { roomWeather } from '../../src/weather/room-weather';

const city = {
  spawn: { x: 0, z: 0, yaw: 0 },
  buildings: [],
  regionRoads: [],
  terrain: {
    x0: -500,
    z0: -500,
    cell: 1000,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  },
  roads: Array.from({ length: 9 }, (_, i) => [
    'residential',
    [
      [-150, 25 * i],
      [0, 25 * i],
      [150, 25 * i],
    ],
  ]),
};
const collision = { walkHeight: () => 0, isClear: () => true } as unknown as CityCollision;
const town = (roomSeed: number) => ({
  traffic: createTrafficPath(city, STREET_CARS, { roomSeed }),
  pedestrians: createPedestrianSim(
    collision,
    city as unknown as PedestrianSurface,
    undefined,
    undefined,
    () => STREET_PEOPLE,
    { roomSeed },
  ),
});
const eye = { x: 0, z: 75 };
const capture = (s: ReturnType<typeof town>): Street => ({
  ...s.traffic.street.capture(),
  people: s.pedestrians.street.capture(),
});

test('room decisions are addressable; a late join and a suspended tab get the same weather', () => {
  const a = roomTime({ room: { since: 1000, seed: 42 }, roomNow: () => 900000 });
  const expected = roomWord(a.seed, 5, 12);
  for (let i = 0; i < 100; i++) roomWord(a.seed, 3, i);
  expect(roomWord(42, 5, 12)).toBe(expected);
  expect(roomWord(42, 4, 12)).not.toBe(expected);
  expect(a.elapsed()).toBe(899);
  expect(roomWeather(a.seed, a.elapsed(), 'random', false)).toEqual(
    roomWeather(42, 899, 'random', false),
  );
  const boundary = 120 + (roomWord(42, 1) % 181);
  const start = roomWeather(42, 0, 'random', false);
  expect(start.wet).toBeGreaterThan(0);
  expect(roomWeather(42, boundary + 1, 'random', false).wet).toBeCloseTo(start.wet - 0.03);
  expect(roomWeather(42, boundary + 50, 'random', false)).toEqual({ kind: 'clear', wet: 0 });
  expect(roomWeather(42, 1e7, 'rain', true).wet).toBe(0);
});

test('room seed and not camera yaw chooses the same initial street; snapshots resume after a late join', () => {
  const a = town(1234),
    b = town(1234);
  for (const [s, yaw] of [
    [a, 0],
    [b, Math.PI],
  ] as const)
    s.pedestrians.update(1 / 60, eye.x, eye.z, yaw);
  expect(capture(a)).toEqual(capture(b));
  expect(capture(a)).not.toEqual(capture(town(4321)));
  expect(a.pedestrians.count()).toBeGreaterThan(0);
  a.traffic.crash(1, { vx: 0, vz: 0, spin: 0, damage: 0.75 });
  for (let step = 0; step < 360; step++) {
    a.traffic.update(1 / 30, eye);
    a.pedestrians.update(1 / 30, eye.x, eye.z, 0);
    if (step % 60 !== 59) continue;
    const state = capture(a);
    const msg = readToRoom(JSON.stringify({ t: 'street', state, at: 321 }));
    expect(msg?.t).toBe('street');
    if (msg?.t !== 'street') throw Error('invalid snapshot');
    b.traffic.street.restore(msg.state, 0);
    b.pedestrians.street.restore(msg.state.people, 0);
    expect(b.traffic.cars[1]?.damage).toBe(0.75);
    for (const [i] of state.cars) {
      const car = a.traffic.cars[i]!,
        copy = b.traffic.cars[i]!;
      expect(Math.hypot(car.x - copy.x, car.z - copy.z)).toBeLessThan(0.05);
    }
    expect(capture(b).people).toEqual(state.people);
  }
});

test('only a fresh, nearby lower slot can steer the street; silence, distance and reconnect release it', () => {
  const state = capture(town(12));
  let now = 10000,
    distance = 4,
    sends = 0;
  const players = new Map([0, 1, 2].map(id => [id, { id } as Player]));
  const link = {
    players,
    you: 1,
    roomNow: () => now,
    connectionGeneration: 1,
    status: '',
    street: () => {
      sends++;
    },
    onStreet: (_by: number, _time: number, _state: Street) => {},
  };
  const follower = shareStreet(town(12), link, () => ({ x: distance, z: 75 }));
  follower.frame(eye);
  follower.frame(eye);
  expect(sends).toBe(1);
  for (const [from, at] of [
    [2, now],
    [0, now - 2000],
  ] as const) {
    link.onStreet(from, at, state);
    follower.frame(eye);
    expect(follower.following()).toBe(false);
  }
  const follow = () => {
    now += 100;
    link.onStreet(0, now, state);
    follower.frame(eye);
    expect(follower.following()).toBe(true);
  };
  follow();
  now += 3100;
  follower.frame(eye);
  expect(follower.following()).toBe(false);
  follow();
  distance = 90;
  follower.frame(eye);
  expect(follower.following()).toBe(false);
  distance = 0;
  follow();
  link.connectionGeneration++;
  follower.frame(eye);
  expect(follower.following()).toBe(false);
  follow();
  players.delete(0);
  follower.frame(eye);
  expect(follower.following()).toBe(false);
});

test('bad checkpoints cannot alias slots, cross the population budget or inject arbitrary fields', () => {
  const state = capture(town(12));
  expect(readStreet({ ...state, cars: [state.cars[0], state.cars[0]] })).toBeNull();
  expect(readStreet({ ...state, people: Array(33).fill([]) })).toBeNull();
  expect(readStreet({ ...state, wrecks: [[0, 0, 0, 0, 0, 0, 0, 0, 0]] })).toBeNull();
  expect(readStreet({ ...state, cars: [[0, 0, NaN, 1, 0, 0, 9000, 0, 0, 0]] })).toBeNull();
});
