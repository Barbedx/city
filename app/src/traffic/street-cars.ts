// A ribbon already knows the next 54 m. Its pen may be two streets ahead: resume from the
// last lane mark behind the rear axle, with the random state BEFORE those turns were chosen.
import type { Street, StreetLayer } from '../net/street';
import { resetTrafficCar, type TrafficCar } from './traffic-car';
import type { TrafficGraph } from './traffic-graph';
import { poseOnRibbon } from './traffic-pose';
import { RIBBON_STEP_M } from './traffic-ribbon';
import { startWreck } from './traffic-wreck';

export type StreetCars = StreetLayer<Pick<Street, 'cars' | 'wrecks'>>;
const cm = (m: number) => Math.round(m * 100);
const REAR_M = 4.5;
const SAME_WRECK_M = 2;
export function streetCars(
  fleet: TrafficCar[],
  graph: TrafficGraph,
  resume: (
    index: number,
    edge: number,
    along: number,
    dir: 1 | -1,
    seed: number,
    pace: number,
    travel: number,
  ) => void,
): StreetCars {
  return {
    capture() {
      const cars: Street['cars'] = [],
        wrecks: Street['wrecks'] = [];
      fleet.forEach((car, i) => {
        if (car.absent) return;
        if (car.wrecked) {
          wrecks.push([
            i,
            cm(car.x),
            cm(car.y),
            cm(car.z),
            Math.round((car.yaw % (2 * Math.PI)) * 1000),
            cm(car.vx),
            cm(car.vz),
            Math.round(car.spin * 1000),
            cm(car.damage),
          ]);
          return;
        }
        const { ribbon, travel } = car;
        let k = Math.max(ribbon.first, Math.floor((travel - REAR_M) / RIBBON_STEP_M));
        while (k > ribbon.first && ribbon.edge(k) < 0) k--;
        while (k < ribbon.end && ribbon.edge(k) < 0) k++;
        if (k >= ribbon.end) return;
        cars.push([
          i,
          ribbon.edge(k),
          cm(ribbon.along(k)),
          ribbon.direction(k),
          ribbon.seed(k),
          cm(Math.max(0, travel - k * RIBBON_STEP_M)),
          Math.round(car.route.pace * 10000),
          cm(car.currentSpeed),
          Math.min(60000, cm(car.wait)),
          cm(car.shift),
        ]);
      });
      return { cars, wrecks };
    },
    restore({ cars, wrecks }, ageS) {
      if (
        cars.some(
          ([i, edge, along]) =>
            !fleet[i] || !graph.edges[edge] || along > cm(graph.edges[edge]!.length),
        ) ||
        wrecks.some(([i]) => !fleet[i])
      )
        return;
      for (const car of fleet) car.absent = true;
      for (const [i, edge, along, dir, seed, travel, pace, speed, wait, shift] of cars) {
        const car = fleet[i]!;
        resume(
          i,
          edge,
          along / 100,
          dir === 1 ? 1 : -1,
          seed,
          pace / 10000,
          (travel + speed * ageS) / 100,
        );
        car.currentSpeed = speed / 100;
        car.wait = wait / 100;
        car.shift = shift / 100;
        poseOnRibbon(car);
      }
      for (const [i, x, y, z, yaw, vx, vz, spin, damage] of wrecks) {
        const car = fleet[i]!;
        // The same stopped wreck is broadcast every two seconds. Keep its crew
        // and timer; the host still owns the actual position and removal.
        const ongoing =
          car.wrecked && Math.hypot(car.x - x / 100, car.z - z / 100) < SAME_WRECK_M
            ? car.incident
            : undefined;
        resetTrafficCar(car);
        car.incident = ongoing;
        Object.assign(car, { x: x / 100, y: y / 100, z: z / 100, yaw: yaw / 1000 });
        startWreck(car, { vx: vx / 100, vz: vz / 100, spin: spin / 1000, damage: damage / 100 });
      }
    },
  };
}
