import { describe, expect, test } from 'bun:test';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { orderStops } from '../../src/drive/order-stops';
import { foodById, MONEY } from '../../src/game/economy';
import { EATERS, RIDERS } from '../../src/game/order-clients';
import {
  makeOrder,
  offerOrders,
  OFFERS,
  orderLength,
  shakeTrip,
  takeOrder,
  tipNow,
  type Stop,
} from '../../src/game/orders';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import { carDrivers } from '../../src/render/cars/car-drivers';
import { driverKey, riderId } from '../../src/render/pedestrian-guests';
import { besideSeat, bodyDriverId, CAR_CABINS } from '../../src/traffic/car-cabin';
import type { CarBody } from '../../src/traffic/car-renderer';

const stop = (x: number, name = `s${x}`): Stop => ({ name, x, z: 0, waitX: x, waitZ: 5 });
const town = Array.from({ length: 60 }, (_, i) => stop(i * 100));
/** Every third stop has a food machine. */
const kitchens = town.filter((_, i) => i % 3 === 0);
const ride = (metres: number) => makeOrder('taxi', RIDERS[0]!, stop(0), stop(metres));

describe('orders', () => {
  test('are different clients, near the car, for a ride worth the way', () => {
    for (let seed = 0; seed < 50; seed++) {
      let n = seed;
      const offers = offerOrders(
        town,
        kitchens,
        stop(3000),
        () => (n = (n * 16807 + 11) % 2147483647) / 2147483647,
      );
      expect(offers).toHaveLength(OFFERS.length);
      expect(new Set(offers.map(({ client }) => client.name)).size).toBe(OFFERS.length);
      for (const order of offers) {
        expect(Math.abs(order.from.x - 3000)).toBeWithin(120, 901);
        expect(orderLength(order)).toBeWithin(700, 3001);
        if (order.kind === 'courier') expect(kitchens).toContain(order.from);
      }
    }
    expect(offerOrders(town, kitchens, { x: 50_000, z: 0 }, Math.random)).toEqual([]);
    const only = offerOrders(town, kitchens, stop(3000), Math.random, ['courier']);
    expect(only.map(({ kind }) => kind)).toEqual(['courier']);
  });

  test('a longer ride pays more, and none beats the English test', () => {
    expect(ride(1000)).toMatchObject({ fare: 45, tip: 18 });
    const longest = ride(3000);
    expect(longest.fare).toBeGreaterThan(ride(1000).fare);
    expect(longest.fare + longest.tip).toBeLessThan(220);
    expect(ride(700).fare).toBeGreaterThan(MONEY.allowance);
  });

  test('holes and crashes melt the tip, never the fare, and only with the client aboard', () => {
    const trip = takeOrder(ride(2000));
    shakeTrip(trip, 'crash', 30);
    expect(tipNow(trip)).toBe(trip.order.tip);
    trip.stage = 'carry';
    shakeTrip(trip, 'hole', 0.5);
    const afterHole = trip.mood;
    expect(afterHole).toBeLessThan(1);
    shakeTrip(trip, 'crash', 30);
    expect(1 - trip.mood).toBeGreaterThan((1 - afterHole) * 5);
    for (let i = 0; i < 20; i++) shakeTrip(trip, 'crash', 30);
    expect(tipNow(trip)).toBe(0);
  });

  test('a careful courier earns as much as a taxi, one who spills the food much less', () => {
    const dinner = makeOrder('courier', EATERS[0]!, stop(0), stop(1500));
    const taxi = ride(1500);
    expect(Math.abs(dinner.fare + dinner.tip - taxi.fare - taxi.tip)).toBeLessThan(10);
    expect(dinner.fare).toBeLessThan(taxi.fare * 0.75);
    const trips = [takeOrder(dinner), takeOrder(taxi)];
    for (const trip of trips) {
      trip.stage = 'carry';
      for (let i = 0; i < 30; i++) shakeTrip(trip, 'hole', 0.5);
    }
    expect(trips[0]!.mood).toBeLessThan(0.6);
    expect(trips[1]!.mood).toBeGreaterThan(0.8);
  });

  test('every client has a grown body and all the lines', () => {
    for (const client of EATERS) expect(foodById(client.food!)).toBeDefined();
    for (const client of [...RIDERS, ...EATERS]) {
      const { category } = PEOPLE_VARIANTS[driverKey(riderId(...client.look)) >> 1]!;
      expect(category).toBe(client.look[0]);
      expect(['man', 'woman', 'oldMan', 'oldWoman']).toContain(category);
      for (const line of [client.hello, client.ouch, client.happy, client.sour])
        expect(line.length).toBeWithin(5, 70);
    }
  });
});

test('stops lie on named blocks of the town, with a free pavement beside them', () => {
  const roads: [string, number[][]][] = [
    ['residential', [[0, 0], [100, 0]]],
    ['residential', [[0, 500], [10, 500]]],
    ['pedestrian', [[0, 900], [100, 900]]],
    ['residential', [[1000, 0], [1100, 0]]],
  ]; // prettier-ignore
  const stops = orderStops(
    { roads },
    {
      street: x => (x < 900 ? 'Сумська вулиця' : null),
      free: (_, z) => z < 0,
      landmarks: [{ name: 'Вокзал', x: 1050, z: 20 }],
    },
  );
  expect(stops.map(({ name }) => name)).toEqual(['Сумська вулиця', 'Вокзал']);
  expect(stops[0]).toMatchObject({ x: 50, waitX: 50, waitZ: -4.5 });
  expect(stops[0]!.z).toBeCloseTo(-1.4);
});

test('the client sits beside the driver and stays in the parked car', () => {
  const draw = (lights: boolean, rider?: number) => {
    const mesh = {
      uniqueId: 7,
      isEnabled: () => true,
      computeWorldMatrix: () => Matrix.Identity(),
    };
    const look = new Float32Array(4);
    const body = { mesh, model: 'octavia', look, lean: new Float32Array(4), lights, rider };
    const seats = new Map<number, number>();
    const bodies = new Set([body as unknown as CarBody]);
    carDrivers(
      new Set(),
      bodies,
      false,
      () => null,
    )(Vector3.Zero(), (id, _, seat) => seats.set(id, seat.x));
    return seats;
  };
  const { x } = CAR_CABINS.octavia!;
  const rider = riderId('woman', 0);
  expect(besideSeat(CAR_CABINS.octavia!)).toBe(besideSeat(CAR_CABINS.octavia!));
  expect([...draw(true)]).toEqual([[bodyDriverId(7), x]]);
  expect([...draw(true, rider)]).toEqual([[rider, -x], [bodyDriverId(7), x]]); // prettier-ignore
  expect([...draw(false, rider)]).toEqual([[rider, -x]]);
  expect(draw(false).size).toBe(0);
});
