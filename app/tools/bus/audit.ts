// Assertions for the optional scheduled fleet in tools/check-traffic.ts.
import type { Coach } from '../../src/bus/driver';
import type { RoadRules } from '../../src/traffic/road-rules';
import type { BodyTable } from '../../src/traffic/traffic-bodies';
import type { TrafficCar } from '../../src/traffic/traffic-car';

const STILL_MPS = 0.02;
const JUMP_M = 3;

export function createBusAudit(site: number, rules: RoadRules, bodies: BodyTable) {
  const stats = {
    busSteps: 0,
    busContacts: 0,
    busRed: 0,
    busGreen: 0,
    busAmber: 0,
    maxBusWaitS: 0,
  };
  const seen = new Map<Coach, number>();
  const waiting = new Map<Coach, number>();
  const name = (b: Coach) => b.plan.route.id + ':' + b.bus;
  function sample(time: number, cars: readonly TrafficCar[], buses: readonly Coach[]) {
    // Check every simulated bus, including those outside the player collision radius.
    for (const bus of seen.keys())
      if (!bus.active) {
        seen.delete(bus);
        waiting.delete(bus);
      }
    for (const [j, bus] of buses.entries()) {
      if (!Number.isFinite(bus.x + bus.z + bus.s + bus.speed))
        throw new Error('Invalid pose of ' + name(bus));
      bodies.set(cars.length + j, bus);
    }
    for (const [j, bus] of buses.entries()) {
      const previous = seen.get(bus);
      if (previous !== undefined && bus.s - previous < JUMP_M)
        for (const light of bus.plan.route.signals) {
          if (previous >= light.s || bus.s < light.s) continue;
          const colour = rules.color(light);
          if (colour === 'red') {
            if (stats.busRed++ === 0)
              console.error(JSON.stringify({ site, time, bus: name(bus), light }));
          } else if (colour === 'amber') stats.busAmber++;
          else stats.busGreen++;
        }
      seen.set(bus, bus.s);
      stats.busSteps++;
      if (bus.state.stop === null && bus.speed < STILL_MPS) {
        const since = waiting.get(bus) ?? time;
        waiting.set(bus, since);
        stats.maxBusWaitS = Math.max(stats.maxBusWaitS, Math.round(time - since));
      } else waiting.delete(bus);
      const slot = cars.length + j;
      for (let i = 0; i < slot; i++) {
        const car = cars[i];
        if (car && !car.active) continue;
        const other = car ?? buses[i - cars.length]!;
        const reach = (other.length + bus.length) / 2 + Math.max(other.width, bus.width);
        if (
          Math.abs(other.x - bus.x) > reach ||
          Math.abs(other.z - bus.z) > reach ||
          !bodies.overlap(slot, i)
        )
          continue;
        if (stats.busContacts++ === 0)
          console.error(
            JSON.stringify({
              site,
              time,
              bus: name(bus),
              s: bus.s,
              other: car ? i : name(buses[i - cars.length]!),
              x: other.x,
              z: other.z,
            }),
          );
      }
    }
  }
  return { sample, stats };
}
