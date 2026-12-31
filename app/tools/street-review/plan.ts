// Chooses the key pictures of every street: the places where the two layouts differ most, seen by a
// driver who comes along the street. No picture is needed to choose them.
//   bun tools/street-review/plan.ts --before <build dir> --after <build dir> --out plan.json [--streets "a,b"]
//     [--town sumy --package <survey package>] [--most 2] [--top 150] [--add plan-of-another-town.json]
// A build dir holds street-layout.json (stage 33_street_layout.py) and audit.json (street_audit.py).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { signedSurveyDistance, surveyPackages } from '../../src/app/survey-catalog';
import { heightReader } from './heights';

type Point = [number, number];
interface Road {
  id: string;
  name: string;
  class: string | null;
  surface: string;
  walk: string;
  width: number;
  pts: Point[];
  /** The settlement, in a package with several of them. */
  place?: string;
}
interface Finding {
  rule: string;
  x: number;
  z: number;
  note: string;
  street: string;
  road: string;
}
interface Layout {
  roads: Road[];
  gateBenches: Point[];
}
export interface Shot {
  x: number;
  z: number;
  yaw: number;
  /** Eyes of the driver, metres of the world. */
  y: number;
  pitch: number;
  why: string[];
}
export interface PlannedStreet {
  town: string;
  name: string;
  slug: string;
  length: number;
  class: string;
  changes: string[];
  fixed: Record<string, number>;
  left: Record<string, number>;
  shots: Shot[];
}

/** The camera stands this far before the thing it shows, m. */
const BACK_M = 13;
/** A sign stands before its junction, so the camera starts farther from it, m. */
const JUNCTION_BACK_M = 22;
/** Two pictures of a street are at least this far apart, m. */
const APART_M = 45;
const LANE_M = 1.3;
const EYE_M = 2.3;
/** What says most in a picture comes first. */
const WEIGHT: Record<string, number> = {
  'lane-paved-walk': 5,
  'lane-asphalt': 5,
  'gate-blocked': 4,
  'sign-on-road': 4,
  'priority-missing': 4,
  'priority-wrong': 4,
  'plate-away': 3,
  'sign-far': 3,
  'sign-turned': 3,
  'sign-behind-fence': 3,
  'sign-hidden': 2,
  'dash-in-junction': 2,
  'dash-on-dirt': 1,
  bench: 2,
};

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    before: { type: 'string' },
    after: { type: 'string' },
    out: { type: 'string', default: 'plan.json' },
    streets: { type: 'string' },
    town: { type: 'string' },
    package: { type: 'string' },
    most: { type: 'string', default: '4' },
    /** Only the streets with the most changes. */
    top: { type: 'string' },
    add: { type: 'string' },
    ground: { type: 'string', default: join(import.meta.dir, '../../public/okhtyrka') },
  },
});
if (!values.before || !values.after) throw Error('--before and --after are required');
const read = <T>(dir: string, file: string): T =>
  JSON.parse(readFileSync(join(dir, file), 'utf8')) as T;
const [was, now] = [values.before, values.after].map(d => read<Layout>(d, 'street-layout.json'));
const [wasBad, nowBad] = [values.before, values.after].map(d => read<Finding[]>(d, 'audit.json'));

const SHOTS = Number(values.most);

const LETTERS: Record<string, string> = Object.fromEntries(
  [...'абвгґдеєжзиіїйклмнопрстуфхцчшщьюя'].map((c, i) => [
    c,
    'a b v h g d e ie zh z y i i i k l m n o p r s t u f kh ts ch sh shch  iu ia'.split(' ')[i]!,
  ]),
);
const slugOf = (name: string): string =>
  [...name.toLowerCase()].map(c => LETTERS[c] ?? (/[a-z0-9]/.test(c) ? c : '-')).join('').replace(/-+/g, '-').replace(/^-|-$/g, ''); // prettier-ignore

// A survey package overlaps the map of Okhtyrka; the game cuts it at the seam.
const pack = values.town ? surveyPackages[values.town] : undefined;
const inside = (road: Road): boolean => !pack || road.pts.every(([x, z]) => signedSurveyDistance(pack, x, z) > 0); // prettier-ignore
const titleOf = (road: Road): string => road.place ? `${road.name} (${road.place})` : road.name; // prettier-ignore
const byName = (layout: Layout): Map<string, Road[]> => {
  const found = new Map<string, Road[]>();
  for (const road of layout.roads)
    if (road.name && road.class && inside(road))
      found.set(titleOf(road), [...(found.get(titleOf(road)) ?? []), road]);
  return found;
};
const lengthOf = (pts: Point[]): number =>
  pts.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - pts[i]![0], z - pts[i]![1]), 0);

function at(pts: Point[], along: number): { x: number; z: number; dx: number; dz: number } {
  let left = Math.max(0, along);
  for (let i = 1; ; i++) {
    const [[ax, az], [bx, bz]] = [pts[i - 1]!, pts[i]!];
    const length = Math.hypot(bx - ax, bz - az) || 1e-6;
    if (left <= length || i === pts.length - 1) {
      const t = Math.min(left / length, 1);
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx, dz };
    }
    left -= length;
  }
}

/** Metres along the nearest of the roads to a point. */
function project(roads: Road[], x: number, z: number) {
  let best = { road: roads[0]!, along: 0, far: Infinity };
  for (const road of roads) {
    let passed = 0;
    for (let i = 1; i < road.pts.length; i++) {
      const [[ax, az], [bx, bz]] = [road.pts[i - 1]!, road.pts[i]!];
      const length = Math.hypot(bx - ax, bz - az) || 1e-6;
      const t = Math.min(
        Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / length ** 2, 0),
        1,
      );
      const far = Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
      if (far < best.far) best = { road, along: passed + length * t, far };
      passed += length;
    }
  }
  return best;
}

function count(rows: Finding[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const { rule } of rows) total[rule] = (total[rule] ?? 0) + 1;
  return total;
}

const groundAt = heightReader(values.ground, values.town, values.package);

const keyOf = (f: Finding): string => `${f.rule} ${Math.round(f.x)} ${Math.round(f.z)}`;
const stillBad = new Set(nowBad!.map(keyOf));
const only = values.streets?.split(',').map(s => s.trim());
const old = byName(was!);
const planned: PlannedStreet[] = [];
for (const [name, roads] of byName(now!)) {
  if (only && !only.includes(name)) continue;
  // A finding of a plate knows only the name of its street.
  const ids = new Set([...roads.map(road => road.id), roads[0]!.name]);
  const before = new Map((old.get(name) ?? []).map(road => [road.id, road]));
  const fixed = wasBad!.filter(f => ids.has(f.road) && !stillBad.has(keyOf(f)));
  const changes = new Set<string>();
  for (const road of roads) {
    const then = before.get(road.id);
    if (then && then.surface !== road.surface)
      changes.add(`surface: ${then.surface} → ${road.surface}`);
    if (then && then.walk !== road.walk) changes.add(`walk: ${then.walk} → ${road.walk}`);
  }
  const spots = fixed.map(f => ({ x: f.x, z: f.z, why: f.rule + (f.note ? ` ${f.note}` : ''), weight: WEIGHT[f.rule] ?? 1 })); // prettier-ignore
  for (const [x, z] of now!.gateBenches)
    if (project(roads, x, z).far < 12) spots.push({ x, z, why: 'bench', weight: WEIGHT.bench! });
  if (!spots.length && !changes.size) continue;
  const places = spots
    .map(spot => ({ ...project(roads, spot.x, spot.z), ...spot }))
    .filter(p => p.far < 40 && Number.isFinite(groundAt(p.x, p.z)));
  const shots: (Shot & { road: Road; along: number })[] = [];
  while (shots.length < SHOTS) {
    const free = places.filter(p => shots.every(s => Math.hypot(s.x - p.x, s.z - p.z) > APART_M));
    const near = (p: (typeof places)[0]) =>
      places.filter(q => q.road === p.road && Math.abs(q.along - p.along - 6) < 16);
    const best = free
      .map(p => ({ p, all: near(p) }))
      .map(c => ({ ...c, score: c.all.reduce((sum, q) => sum + q.weight, 0) }))
      .sort((a, b) => b.score - a.score || a.p.along - b.p.along)[0];
    if (!best) break;
    const { road, along } = best.p;
    // At the beginning of a road there is no room behind the thing: look the other way.
    const away = best.p.why.startsWith('priority') ? JUNCTION_BACK_M : BACK_M;
    const back = along < away && lengthOf(road.pts) - along > away;
    const eye = at(road.pts, back ? along + away : along - away);
    const [dx, dz] = back ? [-eye.dx, -eye.dz] : [eye.dx, eye.dz];
    shots.push({
      x: Number((eye.x - dz * LANE_M).toFixed(2)),
      z: Number((eye.z + dx * LANE_M).toFixed(2)),
      yaw: Number(Math.atan2(-dx, -dz).toFixed(4)),
      // Outside the package there is no ground: use that of the thing itself.
      y: Number(((groundAt(eye.x, eye.z) || groundAt(best.p.x, best.p.z)) + EYE_M).toFixed(2)),
      pitch: -0.1,
      why: [...new Set(best.all.map(q => q.why))].slice(0, 6),
      road,
      along,
    });
  }
  planned.push({
    town: pack?.name ?? 'Охтирка',
    name,
    slug: slugOf(values.town ? `${values.town} ${name}` : name),
    length: Math.round(roads.reduce((sum, road) => sum + lengthOf(road.pts), 0)),
    class: roads[0]!.class!,
    changes: [...changes],
    fixed: count(fixed),
    left: count(nowBad!.filter(f => ids.has(f.road))),
    shots: shots.map(({ road: _road, along: _along, ...shot }) => shot),
  });
}
const weightOf = (s: PlannedStreet): number =>
  Object.entries(s.fixed).reduce((sum, [rule, n]) => sum + n * (WEIGHT[rule] ?? 1), 0);
planned.sort((a, b) => weightOf(b) - weightOf(a));
const chosen = planned.slice(0, values.top ? Number(values.top) : undefined);
chosen.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
const slugs = new Set<string>();
for (const street of chosen) {
  while (slugs.has(street.slug)) street.slug += '-2';
  slugs.add(street.slug);
}
const others = values.add ? (JSON.parse(readFileSync(values.add, 'utf8')) as PlannedStreet[]) : [];
writeFileSync(values.out, JSON.stringify([...others, ...chosen], null, 1));
console.log(
  `${chosen.length} of ${planned.length} streets, ${chosen.reduce((n, s) => n + s.shots.length, 0)} pictures`,
);
