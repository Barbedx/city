// The police cars that chase the player.
import type { Scene } from '@babylonjs/core/scene';
import { boxFromPose, type CityCollision } from '../drive/city-collision';
import { frontWheelAngle } from '../drive/hero/hero-car';
import {
  bodiesHit,
  hitsPerson,
  movesForImpact,
  type ImpactPoint,
  type MovingBody,
} from '../drive/impact-geometry';
import { handlingOf } from '../drive/handling';
import { realCarOf, type PhysicsChoice } from '../drive/realistic';
import type { DynamicObstacles } from '../drive/drive-arms';
import { createDriveMode, type DriveMode, type DriveSurface } from '../drive/drive';
import type { SurfaceHeightSource } from '../drive/surface-index';
import type { CarFleet } from '../drive/car-fleet';
import type { CarModelSpec } from '../traffic/car-catalog';
import { createPoliceCar, PATROL_MODELS, type PoliceCar } from './police-car-mesh';
import { createTrail, driveWay, roadFrom, type Chaser, type TrailPoint } from './pursuit';
import type { Line } from './smooth-way';

/** Full speed by stars, m/s. */
const TOP_MPS = [0, 0, 14, 17, 21, 24] as const;
/** Left this far behind, a car starts again nearer, m. */
const LOST_M = 180;
/** A way by road is looked for again after this long, s. */
const WAY_S = 3;
const SOLID_ID = -1100;
const CONTACT_REACH_M = 8;

export interface PoliceCarPorts {
  fleet(): CarFleet | null;
  models(): readonly CarModelSpec[];
  surface(): DriveSurface | null;
  collision(): CityCollision | null;
  ground: SurfaceHeightSource;
  physics(): PhysicsChoice;
  obstacles(): DynamicObstacles | null;
  nearbyCars(x: number, z: number, reach: number, visit: (body: MovingBody) => void): void;
  protectedPeople(x: number, z: number, reach: number): readonly ImpactPoint[];
  wet(x: number, z: number): boolean;
  way(from: TrailPoint, to: TrailPoint): TrailPoint[] | null;
}

export interface PoliceCars {
  /** `driving`: the player is in a car; `at` where they are, null when nobody can be followed. */
  update(
    dt: number,
    at: TrailPoint | null,
    driving: boolean,
    count: number,
    stars: number,
    /** The player is on the water: cars drive by road to the bank and wait there. */
    shore?: TrailPoint | null,
  ): void;
  positions(): readonly Car[];
  forEachMovingCar(visit: (body: MovingBody) => void): void;
  clear(): void;
  dispose(): void;
}

type Car = Chaser &
  PoliceCar & {
    motor: DriveMode;
    collision: CityCollision;
    solid: number;
    sweep: MovingBody | null;
    blockers: MovingBody[];
    contacts: { protected: readonly ImpactPoint[] };
    /** Off the trail since the player took to the water: goes by road from now on. */
    road?: { line: Line | null; untilS: number };
  };

export function createPoliceCars(scene: Scene, ports: PoliceCarPorts): PoliceCars {
  const trail = createTrail();
  const cars: Car[] = [];
  let timeS = 0;
  let nextSolid = SOLID_ID;
  let nextModel = 0;

  const build = (place: number): Car | null => {
    const fleet = ports.fleet();
    const start = trail.start(place);
    const surface = ports.surface();
    const collision = ports.collision();
    if (!start || !fleet || !surface || !collision) return null;
    const preferred = PATROL_MODELS[nextModel % PATROL_MODELS.length];
    const handling = handlingOf(preferred);
    if (ports.wet(start.x, start.z) || !collision.isClear(start.x, start.z, handling.radius))
      return null;
    const car = createPoliceCar(scene, fleet, ports.models(), 'police', preferred);
    if (!car) return null;
    const { length, width, height } = car.spec;
    nextModel++;
    const blockers: MovingBody[] = [];
    const contacts: Car['contacts'] = { protected: [] };
    const motor: DriveMode = createDriveMode(scene, surface, collision, undefined, ports.ground, {
      hud: false,
      canMove(x, z, yaw) {
        if (ports.wet(x, z)) return false;
        const from = motor.pose();
        const to = { x, y: ports.ground.heightAt(x, z) ?? from.y, z, yaw };
        const body: MovingBody = { from, to, length, width, height };
        const closing = (other: ImpactPoint): boolean =>
          Math.hypot(to.x - other.x, to.z - other.z) <
          Math.hypot(from.x - other.x, from.z - other.z);
        return (
          !blockers.some(other => closing(other.to) && bodiesHit(body, other)) &&
          !contacts.protected.some(person => closing(person) && hitsPerson(body, person, person))
        );
      },
    });
    motor.setHandling(handlingOf(car.spec.id));
    motor.place(start.x, start.z, start.yaw);
    motor.setActive(true);
    const solid = nextSolid--;
    return { ...start, ...car, motor, collision, solid, sweep: null, blockers, contacts };
  };

  const remove = (car: Car): void => {
    car.collision.removeSolid(car.solid);
    car.motor.dispose();
    car.dispose();
  };
  const clear = (): void => {
    for (const car of cars.splice(0)) remove(car);
  };

  return {
    update(dt, at, driving, count, stars, shore = null) {
      timeS += dt;
      if (at && driving && !shore) trail.add(at.x, at.z);
      while (cars.length > count) remove(cars.pop()!);
      for (let i = cars.length - 1; i >= 0; i--)
        if (at && Math.hypot(cars[i]!.x - at.x, cars[i]!.z - at.z) > LOST_M)
          remove(cars.splice(i, 1)[0]!);
      if (at && (driving || shore) && cars.length < count) {
        const car = build(cars.length);
        if (car) cars.push(car);
      }
      for (const car of cars) {
        const { collision, motor, spec, solid } = car;
        const from = motor.pose();
        collision.removeSolid(solid);
        car.blockers.length = 0;
        ports.nearbyCars(from.x, from.z, CONTACT_REACH_M, body => {
          const pose = { ...body.to };
          car.blockers.push({ ...body, from: pose, to: pose });
        });
        car.contacts.protected = ports.protectedPeople(from.x, from.z, CONTACT_REACH_M);
        motor.setReal(ports.physics() === 'real' ? realCarOf(spec.id, spec.kind) : null);
        motor.setObstacles(ports.obstacles());
        const goal = shore ?? (car.road ? at : null);
        if (goal) {
          if (!car.road || timeS > car.road.untilS)
            car.road = { line: roadFrom(car, ports.way(car, goal) ?? []), untilS: timeS + WAY_S };
          driveWay(car, motor, car.road.line, TOP_MPS[stars] ?? 0, dt);
        } else if (at && driving) trail.drive(car, motor, at, TOP_MPS[stars] ?? 0, dt);
        else driveWay(car, motor, null, 0, dt);
        const to = motor.pose();
        const { x, y, z, yaw } = to;
        collision.setSolid(solid, boxFromPose(x, z, yaw, spec.length / 2, spec.width / 2));
        car.sweep = movesForImpact(from, to, spec, dt)
          ? {
              from,
              to,
              length: spec.length,
              width: spec.width,
              height: spec.height,
              police: true,
            }
          : null;
        ports.fleet()?.setPose(car.mesh, x, y, z, yaw, frontWheelAngle(motor.motion()));
        car.flash(timeS);
      }
    },
    positions: () => cars,
    forEachMovingCar(visit) {
      for (const car of cars) if (car.sweep) visit(car.sweep);
    },
    clear() {
      clear();
      trail.clear();
    },
    dispose: clear,
  };
}
