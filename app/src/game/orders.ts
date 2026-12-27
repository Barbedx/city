// Orders of the driver for hire: who goes where, what it pays and how the tip melts on a rough
// ride. Pure: the running game (app/orders.ts) says where the car is and what shook it.
import { RIDERS, type Client } from './order-clients';

/** A place at the kerb where a car can stop, and the pavement beside it. */
export interface Stop {
  name: string;
  x: number;
  z: number;
  waitX: number;
  waitZ: number;
}

export type OrderKind = 'taxi';

export interface Tariff {
  icon: string;
  /** ₴ for getting in and per km as the crow flies. */
  base: number;
  perKm: number;
  /** The full tip as a share of the fare. */
  tip: number;
  /** Share of the tip lost to the hardest pothole and to a crash at `CRASH_FULL_MPS`. */
  hole: number;
  crash: number;
}

export const TARIFFS: Readonly<Record<OrderKind, Tariff>> = {
  taxi: { icon: '🚕', base: 20, perKm: 25, tip: 0.4, hole: 0.01, crash: 0.25 },
};
const CRASH_FULL_MPS = 8;

export interface Order {
  kind: OrderKind;
  client: Client;
  from: Stop;
  to: Stop;
  /** ₴ */
  fare: number;
  /** ₴ for a ride without a single blow. */
  tip: number;
}

export interface Trip {
  order: Order;
  /** On the way to the start of the order, or with the client on board. */
  stage: 'fetch' | 'carry';
  /** What is left of the tip, 0…1. */
  mood: number;
}

/** The start is this far from the car and the end this far from the start, m. */
const FETCH_M = [120, 900] as const;
const CARRY_M = [700, 3000] as const;
export const OFFERS = 3;

const between = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

export const orderLength = ({ from, to }: Order): number => between(from, to);

export function makeOrder(kind: OrderKind, client: Client, from: Stop, to: Stop): Order {
  const tariff = TARIFFS[kind];
  const fare = Math.round(tariff.base + (tariff.perKm * between(from, to)) / 1000);
  return { kind, client, from, to, fare, tip: Math.round(fare * tariff.tip) };
}

/** Takes a random one out of the list. */
const draw = <T>(list: T[], random: () => number): T | undefined =>
  list.splice(Math.floor(random() * list.length), 1)[0];

const ring = (
  stops: readonly Stop[],
  at: { x: number; z: number },
  [near, far]: readonly [number, number],
): Stop[] => stops.filter(stop => between(stop, at) >= near && between(stop, at) <= far);

/** What the dispatcher offers to a car at `at`; empty far from the town. */
export function offerOrders(
  stops: readonly Stop[],
  at: { x: number; z: number },
  random: () => number,
): Order[] {
  const starts = ring(stops, at, FETCH_M);
  const clients = [...RIDERS];
  const offers: Order[] = [];
  while (offers.length < OFFERS && starts.length) {
    const from = draw(starts, random)!;
    const ends = ring(stops, from, CARRY_M).filter(stop => stop.name !== from.name);
    const to = draw(ends, random);
    if (to) offers.push(makeOrder('taxi', draw(clients, random)!, from, to));
  }
  return offers;
}

export const takeOrder = (order: Order): Trip => ({ order, stage: 'fetch', mood: 1 });

/** A pothole (0…1) or a crash (m/s) spoils the ride; an empty car may shake as it likes. */
export function shakeTrip(trip: Trip, what: 'hole' | 'crash', force: number): void {
  if (trip.stage !== 'carry') return;
  const share = what === 'hole' ? force : Math.min(1, force / CRASH_FULL_MPS);
  trip.mood = Math.max(0, trip.mood - TARIFFS[trip.order.kind][what] * share);
}

/** The tip as it stands now, ₴. */
export const tipNow = ({ order, mood }: Trip): number => Math.round(order.tip * mood);
