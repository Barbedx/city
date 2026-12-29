import {
  aim,
  bearing,
  beyondContact,
  deploy,
  drive,
  range,
  settle,
  type Heading,
  type Tank,
} from '../army/armour';
import { type Chassis, chase, dispatch, type Carrier } from '../army/carrier';
import { deployed, inRange, type Attack, type GroundUnit, type Position } from '../army/engagement';
import { wrap } from '../army/flight';
import type { Point, RoadRow } from '../police/route';
import { GROUND_FLEET } from '../render/army/fleet';
import { armyWorld } from './army-world';
import type { Session } from './session';

const TRY_STREET_S = 3;
const ALIGNED_RAD = 0.16;
const ROUTE_S = 0.15;
const TRACK_DETAIL_M = 56;
const CARRIER_ID = 900_004;
const ESCORT_ID = 900_005;
const NO_ROADS: RoadRow[] = [];
type View<T extends Tank> = {
  muzzle(): Position;
  update(dt: number, t: T, animate: boolean): void;
  recoil(): void;
  hide(): void;
  dispose(): void;
};

/** A parked or retrying unit never owns a collider. Each mobile unit has a
 * different ID so the collision query can exempt itself, and only itself. */
function patrol<T extends Tank>(
  unit: GroundUnit,
  world: ReturnType<typeof armyWorld>,
  delayS: number,
  send: (roads: RoadRow[], at: Heading) => T | null,
  move: (
    t: T,
    dt: number,
    at: Point,
    direct: boolean,
    roads: RoadRow[],
    fits: typeof world.open,
  ) => void,
  create: (detail: boolean) => View<T>,
  chassis?: Chassis,
) {
  let vehicle: T | null = null;
  let model: View<T> | null = null;
  let tryInS = delayS;
  let direct = false,
    routeInS = 0;

  function clear() {
    if (vehicle) world.release();
    vehicle = null;
    model?.dispose();
    model = null;
    tryInS = delayS;
  }
  function update(
    dt: number,
    stars: number,
    roads: RoadRow[],
    goal: Heading,
    shot: Attack | null,
    detail: boolean,
  ) {
    if (!deployed(unit, stars)) return clear();
    if (vehicle && beyondContact(vehicle, goal)) {
      world.release();
      model?.hide();
      vehicle = null;
      tryInS = TRY_STREET_S;
    }
    const arrived = !vehicle;
    if (!vehicle && (tryInS -= dt) <= 0) {
      vehicle = send(roads, goal);
      tryInS = TRY_STREET_S;
      if (vehicle && !model) model = create(detail);
    }
    if (!vehicle) return null;
    const t = vehicle;
    const { x, z, yaw } = t;
    // Cache only the route decision. Collision sweeps and the line of fire
    // are still checked on every simulation step, including during a shot.
    if (arrived || (routeInS -= dt) <= 0) {
      direct = world.clear(t, goal);
      routeInS = ROUTE_S;
    }
    move(t, dt, goal, direct, roads, world.open);
    if (arrived || t.x !== x || t.z !== z || t.yaw !== yaw) {
      world.occupy(t);
      if (chassis) settle(t, world.height, chassis.axle * 2, chassis.track);
      else settle(t, world.height);
    }
    const focus = shot?.unit === unit ? shot.target : goal;
    aim(t, dt, focus, world.height(focus.x, focus.z) + 0.4, unit, chassis?.mountY);
    model!.update(dt, t, !!chassis || (detail && range(t, goal) < TRACK_DETAIL_M));
    return t;
  }
  return {
    clear,
    update,
    body: () => vehicle,
    visible: (p: Point) => !!vehicle && inRange(unit, vehicle, p) && world.clear(vehicle, p),
    aligned: (p: Point) =>
      !!vehicle && Math.abs(wrap(vehicle.bearing - bearing(vehicle, p))) < ALIGNED_RAD,
    muzzle: () => model!.muzzle(),
    recoil: () => model?.recoil(),
    state() {
      if (!vehicle) return null;
      const { x, z, yaw, speed } = vehicle;
      return { x, z, yaw, speed };
    },
  };
}

export function groundPatrol(s: Session, world: ReturnType<typeof armyWorld>) {
  function truck(unit: 'carrier' | 'escort', id: number, delayS: number) {
    const { size, create } = GROUND_FLEET[unit];
    const street = armyWorld(s, id, size);
    return patrol<Carrier>(
      unit,
      street,
      delayS,
      (roads, goal) => dispatch(roads, goal, street.open, unit === 'escort', size),
      (...args) => chase(...args, size),
      detail => create(s.scene, detail),
      size,
    );
  }
  // Stagger the initial street search, geometry construction and upload.
  const carrier = truck('carrier', CARRIER_ID, 0.09);
  const escort = truck('escort', ESCORT_ID, 0.58);
  const tank = patrol<Tank>(
    'tank',
    world,
    0.31,
    (roads, goal) => deploy(roads, goal, world.open),
    drive,
    () => GROUND_FLEET.tank.create(s.scene),
  );
  const units = { carrier, escort, tank };
  const vehicles: Tank[] = [];
  const group = [carrier, escort, tank];
  return {
    ...units,
    vehicles: (): readonly Tank[] => vehicles,
    clear() {
      for (const car of group) car.clear();
      vehicles.length = 0;
    },
    update(dt: number, stars: number, goal: Heading, shot: Attack | null, detail: boolean) {
      const roads = (s.surface?.roads ?? NO_ROADS) as unknown as RoadRow[];
      vehicles.length = 0;
      for (const car of group) {
        const body = car.update(dt, stars, roads, goal, shot, detail);
        if (body) vehicles.push(body);
      }
    },
    nearest(at: Point) {
      const first = carrier.body(),
        second = escort.body();
      return first && second
        ? range(at, first) < range(at, second)
          ? first
          : second
        : (first ?? second);
    },
  };
}
