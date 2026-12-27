// From app, with the local map installed:
// bun tools/check-traffic.ts --quality high --hz 24 --seconds 540 [--sweep] [--site 1]
// Add --transit [--start 1760000039] for bus stops and traffic lights.
// Exercise the real lane network and fleet without rendering or player interventions.
// Site 0 is the spawn, 1…N are stop lines. Test all sites when --site is omitted.
import { parseArgs } from 'node:util';
import { createDispatch } from '../src/bus/dispatch';
import { busLines, NETWORK } from '../src/bus/network';
import { createBusAudit } from './bus/audit';
import { isQuality } from '../src/render/quality-levels';
import { movingFleet, parseCarManifest } from '../src/traffic/car-catalog';
import { createRoadRules, type Gate } from '../src/traffic/road-rules';
import { TRAFFIC_LIMIT } from '../src/traffic/traffic';
import { BodyTable } from '../src/traffic/traffic-bodies';
import { createTrafficPath, type TrafficSurface } from '../src/traffic/traffic-path';
import type { TrafficPoint } from '../src/traffic/traffic-roads';

const { values } = parseArgs({
  options: {
    quality: { type: 'string', default: 'high' },
    seconds: { type: 'string', default: '120' },
    hz: { type: 'string', default: '24' },
    sweep: { type: 'boolean' },
    transit: { type: 'boolean' },
    start: { type: 'string', default: '0' },
    site: { type: 'string' },
  },
});
const { quality, sweep, transit } = values;
const origin = Number(values.start);
if (!Number.isFinite(origin)) throw new Error('Expected a starting time in seconds');
const seconds = Number(values.seconds),
  rateHz = Number(values.hz);
if (
  !isQuality(quality) ||
  !Number.isSafeInteger(rateHz) ||
  !Number.isSafeInteger(seconds) ||
  seconds < 1 ||
  rateHz < 1
)
  throw new Error('Expected low, medium or high and positive integer seconds and Hz');
const limit = TRAFFIC_LIMIT[quality];
const dt = 1 / rateHz;
const source: TrafficSurface & { spawn: TrafficPoint } = await Bun.file(
  'public/okhtyrka/drive.json',
).json();
const specs = parseCarManifest(await Bun.file('public/assets/cars/manifest.json').json());
if (!specs) throw new Error('Missing or invalid car catalogue');
const models = movingFleet(
  Array.from({ length: TRAFFIC_LIMIT.high }, (_, i) =>
    i < TRAFFIC_LIMIT.low ? 'primary' : 'residential',
  ),
  specs,
);
const fleet = models.map(id => {
  const model = specs.find(candidate => candidate.id === id);
  if (!model) throw new Error('Missing car ' + id);
  return model;
});
let time = 0;
const rules = createRoadRules(source.roads, () => time);
const stops = rules.gates.filter(g => g.kind === 'stop');
if (!stops.length) throw new Error('No stop lines found');
const sites = transit ? [...NETWORK.stops, ...stops] : [source.spawn, ...stops];

/** A drive across the pool boundary: pass through each district from several angles. */
function viewAt(site: number, centre: TrafficPoint) {
  const view = { x: centre.x, z: centre.z, hx: 0, hz: -1 };
  const ewM = 415,
    nsM = 258,
    ratio = 1.71;
  const phaseRad = site * 4.68,
    rateRadS = site % 2 === 0 ? 0.033 : 0.046;
  return (t: number) => {
    if (sweep) {
      const a = t * rateRadS + phaseRad;
      view.x = centre.x + ewM * Math.sin(a);
      view.z = centre.z + nsM * Math.sin(ratio * a);
      const yaw = Math.atan2(ewM * Math.cos(a), nsM * ratio * Math.cos(ratio * a));
      view.hx = Math.sin(yaw);
      view.hz = Math.cos(yaw);
    }
    return view;
  };
}

const SAME_LEVEL_M = 2;
const GATE_REACH_M = 12;
const APPROACH_COS = 0.77;
/** Much farther than a bumper moves in a step at the test rates. Ignore pool relocations. */
const JUMP_M = 3;

function check(site: number, centre: TrafficPoint) {
  time = origin;
  const view = viewAt(site, centre);
  const path = createTrafficPath(source, TRAFFIC_LIMIT.high);
  path.setLimit(limit);
  path.setRules(rules);
  const { cars } = path;
  if (cars.length !== fleet.length) throw new Error('Missing road graph');
  const dispatch = transit ? createDispatch(busLines(), false) : null;
  const bodies = new BodyTable(cars.length + (dispatch?.fleet.length ?? 0));
  const audit = transit ? createBusAudit(site, rules, bodies) : null;
  const old = cars.map((car, i) => {
    const spec = fleet[i]!;
    car.length = spec.length;
    car.width = spec.width;
    car.height = spec.height;
    car.route.bus = spec.role === 'bus';
    return { x: 0, z: 0, active: false };
  });
  const crossings = { red: 0, amber: 0, green: 0 };
  let active = 0,
    contacts = 0,
    maxWait = 0,
    ms = 0;
  let i = 0,
    x = 0,
    z = 0,
    hx = 0,
    hz = 0;
  const describe = (index: number) => {
    const car = cars[index]!;
    return { index, model: models[index], x: car.x, z: car.z, speed: car.currentSpeed };
  };
  const inspect = (g: Gate) => {
    if (g.kind !== 'stop' || hx * g.hx + hz * g.hz < APPROACH_COS) return;
    const previous = old[i]!;
    const before = (previous.x - g.x) * g.hx + (previous.z - g.z) * g.hz;
    const after = (x - g.x) * g.hx + (z - g.z) * g.hz;
    if (before >= 0 || after < 0) return;
    const t = before / (before - after);
    const lateral =
      (previous.x + t * (x - previous.x) - g.x) * g.hz -
      (previous.z + t * (z - previous.z) - g.z) * g.hx;
    if (Math.abs(lateral) > g.half) return;
    const color = rules.color(g.signal!);
    crossings[color]++;
    if (color === 'red' && crossings.red === 1)
      console.error(JSON.stringify({ site, time, stop: stops.indexOf(g), car: describe(i) }));
  };
  for (let tick = 0; tick < seconds * rateHz; tick++) {
    time = origin + tick * dt;
    const eye = view(tick * dt);
    const start = performance.now();
    const coaches = dispatch?.update(time, eye, cars, null, null);
    path.populate(dt, eye, coaches);
    path.update(dt, eye);
    ms += performance.now() - start;
    for (i = 0; i < cars.length; i++) {
      const car = cars[i]!;
      const previous = old[i]!;
      if (car.active) {
        active++;
        maxWait = Math.max(car.wait, maxWait);
        hx = -Math.sin(car.yaw);
        hz = -Math.cos(car.yaw);
        x = car.x + (car.length / 2) * hx;
        z = car.z + (car.length / 2) * hz;
        if (!Number.isFinite(x + z + car.y + car.currentSpeed + car.wait))
          throw new Error(JSON.stringify({ site, time, car: describe(i) }));
        if (
          previous.active &&
          Math.abs(x - previous.x) < JUMP_M &&
          Math.abs(z - previous.z) < JUMP_M
        )
          rules.forNear(x, z, GATE_REACH_M, inspect);
        previous.x = x;
        previous.z = z;
        bodies.set(i, car);
        for (let j = 0; j < i; j++) {
          const other = cars[j]!;
          if (!other.active || Math.abs(other.y - car.y) > SAME_LEVEL_M) continue;
          const reach = car.length + other.length;
          if (
            Math.abs(car.x - other.x) > reach ||
            Math.abs(car.z - other.z) > reach ||
            !bodies.overlap(i, j)
          )
            continue;
          if (contacts++ === 0)
            console.error(JSON.stringify({ site, time, pair: [describe(i), describe(j)] }));
        }
      }
      previous.active = car.active;
    }
    if (coaches) audit!.sample(time, eye, cars, coaches);
  }
  if (!active || contacts || crossings.red || audit?.stats.busRed || audit?.stats.busContacts)
    process.exitCode = 1;
  const steps = seconds * rateHz;
  console.log(
    JSON.stringify({
      quality,
      hz: rateHz,
      seconds,
      sweep: !!sweep,
      site,
      active,
      contacts,
      ...crossings,
      ...audit?.stats,
      maxWaitS: Math.round(maxWait),
      usPerTick: Math.round((1000 * ms) / steps),
    }),
  );
}

if (values.site === undefined) sites.forEach((p, i) => check(i, p));
else {
  const site = Number(values.site),
    p = sites[site];
  if (!p) throw new Error('Unknown site ' + values.site);
  check(site, p);
}
