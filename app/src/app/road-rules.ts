// The zebras, traffic lights and potholes of the shown town, built once from its streets.
import { busTime } from '../bus/network';
import { createRoadHoles, type RoadHoles } from '../drive/potholes';
import { crossingTables, type Bump } from '../drive/speed-bumps';
import { createRoadRules, type RoadRules } from '../traffic/road-rules';
import type { Session } from './session';

const built = new WeakMap<object, RoadRules>();
const tables = new WeakMap<object, Bump[]>();
const holes = new WeakMap<object, RoadHoles>();

export function raisedCrossings(s: Session): Bump[] {
  const surface = s.surface!;
  let found = tables.get(surface);
  if (!found)
    tables.set(surface, (found = crossingTables(roadRules(s).zebras, surface.bumps ?? [])));
  return found;
}

export function roadHoles(s: Session): RoadHoles {
  const surface = s.surface!;
  let found = holes.get(surface);
  if (!found) {
    const kindAt = (x: number, z: number) => s.surfaceIndex.kindAt?.(x, z) ?? null;
    holes.set(surface, (found = createRoadHoles(surface, raisedCrossings(s), kindAt)));
  }
  return found;
}

export function roadRules(s: Session): RoadRules {
  const surface = s.surface!;
  let rules = built.get(surface);
  if (!rules) {
    rules = createRoadRules(surface.roads, busTime, undefined, surface.signalHeads);
    built.set(surface, rules);
  }
  return rules;
}
