// Writes src/bus/routes.json from the streets of drive.json (needs the downloaded map):
//   bun tools/bus/routes.ts
// Each route goes out and back along the right-hand lane, one-way streets respected.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { stopLimitProblems } from '../../src/bus/limits';
import type { BusNetwork, BusRoute, BusStop, RouteStop } from '../../src/bus/types';
import { createRoadRules } from '../../src/traffic/road-rules';
import { createCityCollision } from '../../src/drive/city-collision';
import { createWheelFit } from './wheel-clearance';
import { buimerTurn } from './turnaround';
import { railStops } from './rail';
import { routeSignals } from './signals';
import { buildTrafficGraph } from '../../src/traffic/traffic-graph';
import { ROUTES, STOPS } from './plan';
import { createLaneGraph, smoothLoop, type LanePoint } from './lanes';

const ROOT = resolve(import.meta.dirname, '../..');
const data = JSON.parse(readFileSync(resolve(ROOT, 'public/okhtyrka/drive.json'), 'utf8'));
const { crossings } = JSON.parse(
  readFileSync(resolve(ROOT, 'public/okhtyrka/crossings.json'), 'utf8'),
);
const { gates } = createRoadRules(data.roads);
const { edges } = buildTrafficGraph(data);
const graph = createLaneGraph(edges);
const fit = createWheelFit(edges, createCityCollision(data));
/** Cruising speed of each kind of route, m/s. */
const CRUISE = { city: 11, intercity: 18 } as const;
/** From the lane to the sign: past the kerb of a street, m. */
const VERGE_M = 1.2;
const DRAWN_HALF_WIDTH_MAX_M = 5.5;
const BAY_M = 13;
/** Enter along the east road, not across the hairpin immediately south of the station. */
const STATION_APPROACH = graph.nearest(782, 1161);

const stops = new Map<string, BusStop>();
const routes: BusRoute[] = [];

for (const plan of ROUTES) {
  const nodes = plan.stops.map(id => graph.nearest(...STOPS[id]!.at));
  const there = plan.stops.slice(1).map((_, i) => graph.path(nodes[i]!, nodes[i + 1]!));
  // Continue around the block or along a turning loop after a stop. A single access
  // road may leave a rural terminal with no second way out.
  const back: LanePoint[][] = [];
  for (let i = nodes.length - 2; i >= 0; i--) {
    const incoming = back.at(-1) ?? there[i]!;
    if (i === 0) {
      const approach = graph.path(STATION_APPROACH, nodes[i]!, undefined, there[0]![1]);
      const road = graph.path(nodes[i + 1]!, STATION_APPROACH, incoming.at(-2), approach[1]);
      back.push([...road.slice(0, -1), ...approach]);
    } else {
      back.push(graph.path(nodes[i + 1]!, nodes[i]!, incoming.at(-2)));
    }
  }
  const legs: LanePoint[][] = [...there, ...back];
  const { points, marks } = smoothLoop(legs, CRUISE[plan.kind]);
  const order = [...plan.stops, ...plan.stops.slice(1, -1).reverse()];
  const last = plan.stops.length - 1;
  const reverse = plan.stops[last] === 'buimer' ? buimerTurn(points, marks, last) : undefined;
  fit(plan.kind, points, marks, reverse);
  const list: RouteStop[] = order.map((id, i) => ({
    stop: id,
    // All routes start at the bus station: each has its own bay, so buses do not stand in one.
    s:
      reverse && i === last
        ? reverse.from
        : Math.round((marks[i]! + (i === 0 ? routes.length * BAY_M : 0)) * 10) / 10,
    terminal: i === 0 || i === last,
    towards: STOPS[plan.stops[i < last ? last : 0]!]!.name,
  }));
  routes.push({
    id: `r${plan.number}`,
    number: plan.number,
    kind: plan.kind,
    name: plan.name,
    fare: plan.fare,
    points,
    stops: list,
    reverse,
    rail: railStops({ points, kind: plan.kind, reverse }, crossings),
    signals: routeSignals({ points, stops: list, kind: plan.kind, reverse }, gates),
  });
  plan.stops.forEach((id, i) => {
    if (stops.has(id)) return;
    const leg = i < last ? there[i]!.slice(0, 2) : there[last - 1]!.slice(-2);
    const [a, b] = leg as [LanePoint, LanePoint];
    const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    const node = i < last ? a : b;
    const out = Math.min(node.halfWidth, DRAWN_HALF_WIDTH_MAX_M) + VERGE_M;
    const { at, shelter, name, settlement, settlementKind } = STOPS[id]!;
    // The sign is on the right of the outbound lane, level with where the bus stands.
    const x = node.x + Math.cos(yaw) * out;
    const z = node.z - Math.sin(yaw) * out;
    if (Math.hypot(node.x - at[0], node.z - at[1]) > 60) console.warn(`${name}: far from plan`);
    stops.set(id, {
      id,
      name,
      settlement,
      settlementKind,
      x: Math.round(x * 10) / 10,
      z: Math.round(z * 10) / 10,
      yaw: Math.round(yaw * 1000) / 1000,
      shelter,
    });
  });
  console.log(plan.number, 'loop', Math.round(marks.at(-1)!), 'm', points.length, 'points');
}

const network: BusNetwork = { stops: [...stops.values()], routes };
const problems = stopLimitProblems(network);
if (problems.length) throw new Error(problems.join('; '));
const path = resolve(ROOT, 'src/bus/routes.json');
const options = await resolveConfig(path);
writeFileSync(path, await format(JSON.stringify(network), { ...options, filepath: path }));
