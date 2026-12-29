// A temporary path, not a teleport or a collision exemption. The normal bumper,
// walker, fence and signal checks all see the lane change on the driver's ribbon.
import type { BodyTable, RoadBody } from './traffic-bodies';
import type { TrafficCar } from './traffic-car';
import type { TrafficGraph } from './traffic-graph';
import { RIBBON_STEP_M as STEP } from './traffic-ribbon';
import { probeRibbon } from './traffic-pose';
import type { RoadHeight } from './traffic-height';

const APPROACH_M = 30;
const TAPER_M = 12;
const PASS_MPS = 5;
const GAP_M = 1.5;
const MAX_BEND_COS = 0.995;
const STOP_BUFFER_M = 5;
const BRAKE_MPS2 = 4;

export class IncidentLane {
  private until = 0;
  private owner?: TrafficCar;
  private stops: RoadBody[] = [];

  // Hold both approaches until the tail has merged back. A driver who is
  // already passing does not see the stop lines behind and beside them.
  guard(bodies: BodyTable) {
    const car = this.owner;
    if (
      !car?.active ||
      car.wrecked ||
      car.travel >= this.until ||
      car.ribbon.passEnd !== this.until
    )
      return false;
    for (const stop of this.stops) bodies.addStop(stop, car);
    return true;
  }

  open(
    index: number,
    cars: TrafficCar[],
    bodies: BodyTable,
    graph: TrafficGraph,
    height: RoadHeight,
  ) {
    const wreck = cars[index]!;
    for (const car of cars) {
      const { ribbon: r, travel } = car;
      if (!car.active || car.wrecked || car.route.bus || car.shift || r.passEnd > travel) continue;
      const dx = wreck.x - car.x,
        dz = wreck.z - car.z;
      if (Math.abs(dx) > APPROACH_M || Math.abs(dz) > APPROACH_M) continue;
      const k = Math.floor(travel / STEP),
        edge = r.edge(k),
        road = graph.edges[edge];
      if (!road || road.oneWay || road.roundabout) continue;
      const hx = r.hx(k),
        hz = r.hz(k);
      const ahead = dx * hx + dz * hz,
        side = dz * hx - dx * hz;
      const offset = 2 * road.laneM;
      const clear = (wreck.length + car.length) / 2 + GAP_M;
      const zone = clear + TAPER_M;
      if (ahead < zone + car.length / 2 || ahead > APPROACH_M || Math.abs(side) > car.width / 2)
        continue;
      const end = Math.ceil((travel + ahead + zone) / STEP);
      if (end >= r.end) continue;
      let safe = true;
      for (let j = k; j <= end; j++) {
        if (r.edge(j) !== edge || r.hx(j) * hx + r.hz(j) * hz < MAX_BEND_COS) {
          safe = false;
          break;
        }
        if (
          Math.abs(j * STEP - travel - ahead) < clear &&
          bodies.distance(index, r.x(j) + r.hz(j) * offset, r.z(j) - r.hx(j) * offset) <
            car.width / 2 + GAP_M / 2
        ) {
          safe = false;
          break;
        }
      }
      if (!safe) continue;
      // Do not cut off an oncoming car, or overtake a queue and merge into it.
      for (let j = 0; j < bodies.count; j++) {
        if (cars[j] === wreck || cars[j] === car || !Number.isFinite(bodies.x[j])) continue;
        const x = bodies.x[j]! - car.x,
          z = bodies.z[j]! - car.z;
        const across = z * hx - x * hz;
        const radius = Math.hypot(bodies.halfWidth[j]!, bodies.halfLength[j]!);
        if (across > radius + car.width / 2 || across < -offset - radius - car.width / 2) continue;
        const along = x * hx + z * hz;
        const closing = Math.max(0, -bodies.vx[j]! * hx - bodies.vz[j]! * hz);
        if (
          along > -radius &&
          along < ahead + zone + STOP_BUFFER_M + radius + closing ** 2 / (2 * BRAKE_MPS2)
        ) {
          safe = false;
          break;
        }
      }
      if (!safe) continue;
      for (let j = k; j <= end; j++) {
        const t = Math.min(1, (zone - Math.abs(j * STEP - travel - ahead)) / TAPER_M);
        if (t <= 0) continue;
        r.divert(j, offset * t * t * (3 - 2 * t), PASS_MPS);
        probeRibbon(r, j, height);
      }
      this.owner = car;
      this.until = r.passEnd = end * STEP + car.length / 2;
      const gate = (along: number, left: number) => ({
        x: car.x + hx * along + hz * left,
        z: car.z + hz * along - hx * left,
        yaw: car.yaw,
        width: car.width,
        length: 0.4,
      });
      this.stops = [gate(ahead - zone, 0), gate(ahead + zone + STOP_BUFFER_M, offset)];
      return this.guard(bodies);
    }
    return false;
  }
}
