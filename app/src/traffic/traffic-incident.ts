// A recovery crew uses the crashed driver's last stretch of road. Reverse up to
// the casualty, lift the front axle, then follow the same road out of the scene.
import { boxFromPose } from '../drive/city-collision';
import type { BodyTable, RoadBody } from './traffic-bodies';
import type { TrafficCar } from './traffic-car';
import type { RoadHeight } from './traffic-height';
import type { CollideBody } from './traffic-wreck';
import type { PeopleGrid } from './people-grid';
import { RIBBON_STEP_M, type RibbonSample } from './traffic-ribbon';
import { createArmScanner, type TrafficObstacles } from './traffic-arms';

const PATROL_S = 8;
const PATROL_LEAVES_S = 28;
const PATROL_NEAR_M = 20;
const DISPATCH_S = 38;
const HOOK_S = 56;
const LIFT_S = 8;
// A second accident, a blocked approach or a player camping on the hook
// must not permanently consume the lane or a fleet slot.
const DEADLINE_S = 112;
const REVERSE_MPS = 3.5;
const LEAVE_MPS = 5;
const RUN_M = 48;
const RETURN_M = 12;
const LIFT_M = 0.72;
export const TRUCK_M = 6;
export const HITCH_M = 1.1;
interface IncidentWorld {
  cars: TrafficCar[];
  bodies: BodyTable;
  people: PeopleGrid;
  height: RoadHeight;
  collide: CollideBody | null;
  patrolNear?: (x: number, z: number, radius: number) => boolean;
}

export interface Responder extends RoadBody {
  y: number;
  wheelSpin: number;
  tow: boolean;
  lift: number;
}
const pose: RibbonSample = { x: 0, y: 0, z: 0, hx: 0, hz: 0, bank: 0 };
const arms = createArmScanner();
const yawTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Incident {
  age = 0;
  vehicle: Responder | null = null;
  private at = 0;
  private origin = 0;
  private dx = 0;
  private dz = 0;
  private heading = 0;
  private served = false;
  private lifting = 0;
  constructor(
    private readonly world: IncidentWorld,
    private readonly index: number,
  ) {}

  private readonly next: Responder = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    width: 0,
    length: 0,
    wheelSpin: 0,
    lift: 0,
    tow: false,
  };

  get attached() {
    return this.lifting > 0;
  }

  private sample(car: TrafficCar, along: number) {
    car.ribbon.sample(this.origin + along, pose);
    const share = Math.max(0, 1 - along / RETURN_M);
    pose.x += share * this.dx;
    pose.z += share * this.dz;
  }

  private start(car: TrafficCar, tow: boolean) {
    const { ribbon } = car;
    ribbon.sample(car.travel, pose);
    const along = (car.x - pose.x) * pose.hx + (car.z - pose.z) * pose.hz;
    this.origin = Math.max(ribbon.first * RIBBON_STEP_M, car.travel + along);
    ribbon.sample(this.origin, pose);
    this.dx = car.x - pose.x;
    this.dz = car.z - pose.z;
    // A shared-street snapshot may describe a wreck without its old route.
    // Never drag it across a block to an unrelated road from the previous slot.
    if (Math.hypot(this.dx, this.dz) > RETURN_M) return false;
    this.heading = car.yaw;
    this.at = Math.min(RUN_M, (ribbon.end - 1) * RIBBON_STEP_M - this.origin);
    this.next.length = tow ? TRUCK_M : 4.6;
    this.next.width = tow ? 2.25 : 1.9;
    this.next.lift = 0;
    this.next.tow = tow;
    return true;
  }

  // The spare slot is scratch, not a road user. Test full footprints including
  // parked cars, the player, other recovery crews and the tail of the load.
  private clear(body: Responder) {
    const { people, bodies, collide } = this.world;
    const slot = bodies.count;
    if (slot >= bodies.capacity) return false;
    bodies.set(slot, body);
    for (let j = 0; j < slot; j++) {
      if (j === this.index || !Number.isFinite(bodies.x[j])) continue;
      if (bodies.overlap(slot, j)) return false;
    }
    if (
      people.some(
        body.x,
        body.z,
        body.length,
        person =>
          Math.abs(person.y - body.y) < 2 && bodies.distance(slot, person.x, person.z) < 0.8,
      )
    )
      return false;
    return !collide?.(boxFromPose(body.x, body.z, body.yaw, body.length / 2, body.width / 2)).hit;
  }

  step(dt: number, obstacles: TrafficObstacles | null) {
    const { cars, bodies, height, patrolNear } = this.world;
    const car = cars[this.index]!;
    this.age += dt;
    if (this.age >= DEADLINE_S) return this.finish(car, bodies);
    if (car.vx || car.vz || car.spin) {
      this.vehicle = null;
      this.lifting = 0;
      return;
    }
    if (this.age < PATROL_S) return;
    if (
      !this.vehicle &&
      !this.served &&
      (patrolNear?.(car.x, car.z, PATROL_NEAR_M) ||
        cars.some(
          c =>
            c.active &&
            ((!c.wrecked && c.police) || c.incident?.vehicle) &&
            Math.hypot(c.x - car.x, c.z - car.z) < PATROL_NEAR_M,
        ))
    )
      this.served = true;
    const tow = this.age >= DISPATCH_S;
    if (!tow && this.served) return;
    if (this.vehicle?.tow !== tow) {
      this.vehicle = null;
      if (!tow && this.age >= PATROL_LEAVES_S) return;
      if (!this.start(car, tow)) return;
      // Never reverse into the exit of a lane already lent to a driver.
      for (const other of cars) {
        if (other === car || !other.active) continue;
        if (
          other.ribbon.passEnd > other.travel &&
          Math.hypot(other.x - car.x, other.z - car.z) < RUN_M
        )
          return;
        if (Math.hypot(other.x - car.x, other.z - car.z) > RUN_M + other.length) continue;
        for (let m = car.length / 2 + 3; m <= this.at; m += 3) {
          this.sample(car, m);
          if (Math.hypot(other.x - pose.x, other.z - pose.z) < other.width / 2 + 2) return;
        }
      }
    }
    const rig = this.next;
    const gap = (rig.length + car.length) / 2 + (tow ? HITCH_M : 3);
    const end = Math.min(RUN_M, (car.ribbon.end - 1) * RIBBON_STEP_M - this.origin);
    if (end <= gap) return;
    const leaving = tow ? this.lifting >= LIFT_S : this.age >= PATROL_LEAVES_S;
    const next = leaving
      ? Math.min(end, this.at + dt * LEAVE_MPS)
      : Math.max(gap, this.at - dt * REVERSE_MPS);
    this.sample(car, next);
    rig.x = pose.x;
    rig.z = pose.z;
    rig.y = height(rig.x, rig.z);
    rig.yaw = Math.atan2(-pose.hx, -pose.hz);
    const dir = leaving ? 1 : -1;
    const crossing =
      obstacles &&
      arms.scan(obstacles, rig.x, rig.z, pose.hx * dir, pose.hz * dir) < rig.length / 2 + 1;
    if (!crossing && this.clear(rig) && !bodies.overlap(bodies.count, this.index)) {
      let free = true;
      if (tow && next >= gap && (this.attached || (next === gap && this.age >= HOOK_S))) {
        const lift = Math.min(LIFT_S, this.lifting + dt);
        this.sample(car, next - gap);
        const yaw =
          this.heading + yawTo(this.heading, Math.atan2(-pose.hx, -pose.hz)) * (lift / LIFT_S);
        const y = height(pose.x, pose.z);
        const load = { ...rig, length: car.length, width: car.width, x: pose.x, z: pose.z, y, yaw };
        free = this.clear(load);
        if (free) {
          this.lifting = lift;
          rig.lift = lift / LIFT_S;
          car.x = pose.x;
          car.z = pose.z;
          car.y = y + (rig.lift * LIFT_M) / 2;
          car.yaw = yaw;
          car.pitch = -Math.atan((rig.lift * LIFT_M) / car.length);
          car.wheelSpin += (next - this.at) / 0.3;
          bodies.set(this.index, car);
        }
      }
      if (free) {
        rig.wheelSpin += (next - this.at) / 0.4;
        this.at = next;
        if (!this.vehicle) this.vehicle = { ...rig };
        else Object.assign(this.vehicle, rig);
      }
    }
    if (leaving && this.at >= end) {
      if (tow) return this.finish(car, bodies);
      this.vehicle = null;
      this.served = true;
    }
    if (this.vehicle) bodies.add(this.vehicle);
  }

  private finish(car: TrafficCar, bodies: BodyTable) {
    this.vehicle = null;
    car.active = false;
    car.absent = true;
    car.absentFor = 0;
    car.incident = undefined;
    bodies.empty(this.index);
  }
}
