// Read-only inventory of Okhtyrka. Never run a generator, fetch data or update a baseline here.
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rowCorners, quadCentre, type Pt } from '../../src/build/geometry';
import { CELL_M, type Evidence, type Inventory } from '../../src/build/inventory';
import { Grid } from './grid';
import { fingerprint, history, json, read, root, sources } from './input';
import { sites, type Things } from './sites';
import { rules, models, type Targets } from './world';

function collect() {
  const city = 'app/public/okhtyrka/';
  const world = read(city + 'world.version').trim();
  const { buildingIds, infillRegistry } = json(city + 'world.json');
  const registryHash = fingerprint('world/map/measured/infill-base.json');
  if (registryHash !== infillRegistry?.sha256)
    throw Error('Infill registry does not match world.json');
  const { buildings, roads, roadIds } = json(city + 'drive.json');
  const { trees, sites: ranges } = json(city + 'trees.json');
  const plan = json('app/public/assets/things/street.json');
  if (!world || plan.world !== world) throw Error(`Mismatched worlds: ${plan.world} / ${world}`);
  if (buildings.length !== buildingIds.length || roads.length !== roadIds.length)
    throw Error('Misaligned IDs');
  const grid = new Grid();
  const records: Evidence[] = [];
  const targets: Targets = new Map();
  const counts: Record<string, number> = {};
  function observe(kind: string, origin: 'generated' | 'imported' | 'unknown', p: Pt) {
    const key = kind + '/' + origin;
    counts[key] = (counts[key] ?? 0) + 1;
    grid.count(p, origin);
  }
  const buildingIndex = buildings.map((row: number[], i: number) => {
    const id: string | null = buildingIds[i];
    const quad = rowCorners(row);
    if (id) {
      if (targets.has(id)) throw Error(`Ambiguous ID ${id}`);
      targets.set(id, quad);
    }
    const origin = id?.startsWith('infill/')
      ? 'generated'
      : /^(osm\/\d+|ms\/[a-f0-9]+)$/.test(id ?? '')
        ? 'imported'
        : 'unknown';
    observe('building', origin, quadCentre(quad));
    return [id, origin];
  });
  roadIds.forEach((id: string | null, i: number) => {
    if (id) targets.set(id, roads[i][1]);
  });
  rules(records, targets);
  models(records);
  const matched = sites(records, plan.things);
  const unmatchedThings: Record<string, number[]> = {};
  for (const [name, rows] of Object.entries(plan.things as Things)) {
    rows.forEach((row, i) => {
      if (matched.has(row)) return;
      observe('street', 'unknown', [row[0], row[2]]);
      (unmatchedThings[name] ??= []).push(i);
    });
  }
  const treeRanges: [number, number][] = [];
  for (const key of ['edge', 'wood', 'belt', 'river']) {
    const range = ranges[key];
    if (
      !range ||
      !Number.isInteger(range[0]) ||
      !Number.isInteger(range[1]) ||
      range[0] < 0 ||
      range[1] < range[0] ||
      range[1] > trees.length
    )
      throw Error(`Invalid tree range ${key}`);
    treeRanges.push(range);
  }
  trees.forEach(([x, , z]: [number, number, number], i: number) => {
    const generated = treeRanges.some(([a, b]) => i >= a && i < b);
    observe('tree', generated ? 'generated' : 'unknown', [x, z]);
  });
  records.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const unresolved: string[] = [];
  for (const [i, r] of records.entries()) {
    if (r.id === records[i - 1]?.id) throw Error(`Ambiguous record ${r.id}`);
    counts[r.origin] = (counts[r.origin] ?? 0) + 1;
    if (!r.points.length || (r.status && r.status !== 'matched')) unresolved.push(r.id);
  }
  const cells = grid.finish(records);
  const inventory: Inventory = { version: 1, world, sources, records, cells };
  return {
    ...inventory,
    history: history(),
    counts,
    unresolved,
    cellMetres: CELL_M,
    // Array positions are references into these exact hashed inputs, never persistent IDs.
    observations: { infillRegistry, buildingIndex, unmatchedThings, treeRanges },
  };
}
const out = join(root, '.cache/inventory.json');
const temp = `${out}.${process.pid}.tmp`;
try {
  const report = collect();
  mkdirSync(join(root, '.cache'), { recursive: true });
  writeFileSync(temp, JSON.stringify(report));
  renameSync(temp, out);
  console.log(
    `${report.world}: ${report.records.length} records, ${report.cells.length} cells, ${report.unresolved.length} unresolved`,
  );
  console.log(report.counts);
  console.log(`Local snapshot: ${out}`);
} finally {
  rmSync(temp, { force: true });
}
