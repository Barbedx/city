// The timetable sets the fastest possible trip. A solo driver who meets a queue loses
// time on that trip. Every passenger, door and stop display uses the same delayed clock.
import type { RoadBody } from '../traffic/traffic-bodies';
import type { TrafficPoint } from '../traffic/traffic-roads';
import { advance, type Car, type Coach } from './driver';
import { SHAPES } from './seats';
import type { Line } from './timetable';

export const ACTIVE_M = 450;
export const KEEP_M = 520;
const FORGET_M = 560;
const RESUME_S = 0.4;
const TURN_NOTICE_M = 50;
const TURN_CLEAR_M = 6;

export function createDispatch(plans: readonly Line[], shared: boolean) {
  const fleet: Coach[] = [];
  let previous = -Infinity;
  const lines = plans.map(plan => {
    const delay = new Float64Array(plan.buses);
    const { width, length } = SHAPES[plan.route.kind];
    const start = fleet.length;
    for (let bus = 0; bus < plan.buses; bus++) {
      fleet.push({
        plan,
        bus,
        slot: -1,
        behind: null,
        yielding: null,
        delay,
        state: plan.state(bus, 0),
        active: false,
        s: 0,
        speed: 0,
        x: 0,
        z: 0,
        yaw: 0,
        length,
        width,
      });
    }
    return {
      ...plan,
      state: (i: number, t: number) =>
        t === previous ? fleet[start + i]!.state : plan.state(i, t - delay[i]!),
      nextAt: (index: number, time: number) => plan.nextAt(index, time, delay),
    };
  });

  const near: Coach[] = [];
  function update(
    now: number,
    eye: TrafficPoint,
    cars: readonly Car[],
    player: RoadBody | null,
    walker: TrafficPoint | null,
    isClosed?: (id: string) => boolean,
  ) {
    const dt = now - previous;
    previous = now;
    near.length = 0;
    for (const bus of fleet) {
      const { plan, bus: i, delay } = bus;
      bus.giveWay = -1;
      bus.behind = null;
      bus.yielding = null;
      bus.slot = cars.length + (player ? 1 : 0) + near.length;
      let next = plan.state(i, now - delay[i]!);
      const p = plan.path.at(next.s);
      const distance2 = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2;
      // A bus waiting at red must not regain its cruising speed if the
      // camera strays just beyond the loading radius for a single frame.
      const radius = bus.active ? KEEP_M : ACTIVE_M;
      if (distance2 > radius * radius) {
        bus.active = false;
        bus.state = next;
        bus.x = p.x;
        bus.z = p.z;
        if (delay[i] && distance2 > FORGET_M * FORGET_M) {
          const dueState = plan.state(i, now);
          const due = plan.path.at(dueState.s);
          if (Math.hypot(due.x - eye.x, due.z - eye.z) > FORGET_M) {
            delay[i] = 0;
            bus.state = dueState;
            bus.x = due.x;
            bus.z = due.z;
          }
        }
        continue;
      }
      // Only solo traffic is local. Different players in a room must see the same bus.
      if (!shared && bus.active && dt > 0 && dt < RESUME_S && next.speed > 0) {
        next = advance(bus, next, now, dt, cars, fleet, player, walker, isClosed);
      }
      const at = plan.path.pose(next.s);
      bus.state = next;
      bus.active = true;
      bus.s = next.s;
      bus.speed = next.speed;
      bus.x = at.x;
      bus.z = at.z;
      bus.yaw = at.yaw;
      const velocity = plan.path.reversing(next.s) ? bus.speed : -bus.speed;
      bus.vx = Math.sin(at.yaw) * velocity;
      bus.vz = Math.cos(at.yaw) * velocity;
      const reverse = plan.route.reverse;
      if (reverse) {
        const turning = bus.s >= reverse.from - TURN_NOTICE_M && bus.s <= reverse.to + TURN_CLEAR_M;
        if (turning) {
          if (!bus.reversingInto) {
            const from = plan.path.at(reverse.from);
            const to = plan.path.at(reverse.to);
            bus.reversingInto = {
              reservedBy: bus,
              x: (from.x + to.x) / 2,
              z: (from.z + to.z) / 2,
              yaw: Math.atan2(from.x - to.x, from.z - to.z),
              length: bus.length + reverse.to - reverse.from,
              width: 2 * bus.width,
            };
          }
        } else bus.reversingInto = undefined;
      }
      near.push(bus);
    }
    return near;
  }
  return { lines, fleet, update };
}
