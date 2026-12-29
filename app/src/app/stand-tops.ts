// The cars and yard things round the walker as bodies to climb (drive/tops.ts), as they stand now.
import { boxShape, CAR_RIM_M, carTop } from '../drive/car-tops';
import type { TopBody, VisitTops } from '../drive/tops';
import { carDimensions, type CarKind } from '../traffic/car-model';
import { carRenderer } from '../traffic/car-renderer';
import type { Session } from './session';

/** Kept for one tick and a step or two of the walker, m and ms. */
const HOLD_M = 1;
const HOLD_MS = 8;
const REACH_M = 9;
/** A car that rolls slower than this stands, m/s. */
const STANDING_MPS = 0.3;
/** Buses and lorries: no model of a car is so high. */
const TALL_M = 2.4;

export function createStandTops(s: Session): VisitTops {
  let bodies: TopBody[] = [];
  let [atX, atZ, atMs] = [NaN, NaN, -Infinity];

  function gather(x: number, z: number): TopBody[] {
    const found: TopBody[] = [];
    const near = (p: { x: number; z: number }): boolean =>
      Math.abs(p.x - x) < REACH_M && Math.abs(p.z - z) < REACH_M;
    s.thingTops?.(x, z, REACH_M, body => found.push(body));
    const left = new Map(s.fleet?.list().map(car => [car.id, car]));
    s.collision?.forEachCar(x, z, REACH_M, (source, id) => {
      if (source === 'parked') {
        const at = s.parkedCars?.placementOf(id);
        if (!at) return;
        const { shape } = carTop(at.spec.kind, at.model);
        const { sx, sy, sz } = at;
        const tilt = { tiltX: Math.tan(at.roll), tiltZ: Math.tan(at.pitch) };
        found.push({ shape, x: at.x, y: at.y, z: at.z, yaw: at.yaw, sx, sy, sz, ...tilt, rimM: CAR_RIM_M }); // prettier-ignore
        return;
      }
      const car = left.get(id);
      if (!car) return;
      const open = (carRenderer(s.scene).bodyOf?.(car.mesh)?.roof ?? 0) > 0.5;
      const { x, y, z, yaw } = car;
      found.push({ ...carTop(car.kind, car.model, open), x, y, z, yaw, rimM: CAR_RIM_M });
    });
    const drives = (
      to: { x: number; y: number; z: number; yaw: number },
      kind: CarKind,
      model: string | undefined,
      moving: boolean,
      size = carDimensions(kind, model),
    ): void => {
      if (!near(to)) return;
      const top =
        size.height > TALL_M ? { shape: boxShape(size.length, size.width, size.height) } : carTop(kind, model); // prettier-ignore
      const { x, y, z, yaw } = to;
      found.push({ ...top, x, y, z, yaw, rimM: CAR_RIM_M, moving });
    };
    s.traffic?.forEachNearbyCar(x, z, REACH_M, ({ from, to, model, length, width, height }) => {
      const moving = Math.hypot(to.x - from.x, to.z - from.z) > STANDING_MPS / 60;
      drives(to, 'sedan', model || undefined, moving, { length, width, height });
    });
    for (const { motor, spec } of s.law?.policeCars() ?? []) {
      const pose = motor.pose();
      drives(pose, spec.kind, spec.id, Math.abs(pose.speed) > STANDING_MPS);
    }
    for (const { car, ...to } of s.stationPatrols) drives(to, car.spec.kind, car.spec.id, false);
    for (const bus of s.buses?.roadBodies() ?? []) {
      if (!near(bus)) continue;
      const y = s.surfaceIndex.heightAt(bus.x, bus.z) ?? s.collision!.walkHeight(bus.x, bus.z);
      const moving = Math.hypot(bus.vx ?? 0, bus.vz ?? 0) > STANDING_MPS;
      const shape = boxShape(bus.length, bus.width, BUS_TOP_M);
      found.push({ shape, x: bus.x, y, z: bus.z, yaw: bus.yaw, rimM: CAR_RIM_M, moving });
    }
    return found;
  }

  return (x, z, _reach, visit) => {
    const now = performance.now();
    if (!(Math.hypot(x - atX, z - atZ) < HOLD_M * 3 && now - atMs < HOLD_MS)) {
      bodies = gather(x, z);
      [atX, atZ, atMs] = [x, z, now];
    }
    bodies.forEach(visit);
  };
}
/** Height of a route bus over the road, m. */
const BUS_TOP_M = 3.05;
