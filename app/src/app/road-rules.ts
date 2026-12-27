// The zebras and traffic lights of the shown town, built once from its streets.
import { busTime } from '../bus/network';
import { crossingTables, type Bump } from '../drive/speed-bumps';
import { createRoadRules, type RoadRules } from '../traffic/road-rules';
import type { Session } from './session';

const built = new WeakMap<object, RoadRules>();
const tables = new WeakMap<object, Bump[]>();

export function raisedCrossings(s: Session): Bump[] {
  const surface = s.surface!;
  let found = tables.get(surface);
  if (!found)
    tables.set(surface, (found = crossingTables(roadRules(s).zebras, surface.bumps ?? [])));
  return found;
}

export function roadRules(s: Session): RoadRules {
  const surface = s.surface!;
  let rules = built.get(surface);
  if (!rules) built.set(surface, (rules = createRoadRules(surface.roads, busTime)));
  return rules;
}
