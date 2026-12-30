// Re-read all final files on every gate. A previous report is never an authorization.
import { resolve, join } from 'node:path';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { regionVillages, villageSummary } from './villages';
import { Routes } from './routes';
import { readBridges } from '../../src/traffic/bridge-height';
import { surveyPackages } from '../../src/app/survey-catalog';
import { surveyLandCutout } from '../../src/app/survey-stream';
import { Audit, TileAudit } from '../../../tools/world-builder/map/quality/audit';
import { city, survey } from './read';
import { directoryHash, sha } from '../../../scripts/releases';

const root = resolve(import.meta.dir, '../../..');
const report = join(root, '.cache/quality.json');
const audit = new Audit();
const paths = new Map(
  ['okhtyrka', ...Object.keys(surveyPackages)].map(name => [name, join(root, 'app/public', name)]),
);
for (const arg of process.argv.slice(2)) {
  const i = arg.indexOf('=');
  const name = arg.slice(0, i);
  if (i < 1 || !paths.has(name) || !arg.slice(i + 1)) throw Error(`Unknown quality target: ${arg}`);
  paths.set(name, resolve(arg.slice(i + 1)));
}
const hashes = () => Object.fromEntries(Array.from(paths, ([k, v]) => [k, directoryHash(v)]));
const rules = () =>
  sha(
    ['tools/world-builder/map/quality', 'app/tools/map-quality', 'app/src']
      .map(p => directoryHash(join(root, p)))
      .join('\n'),
  );
mkdirSync(join(root, '.cache'), { recursive: true });
rmSync(report, { force: true });
const packages = hashes(),
  code = rules();
const path = paths.get('okhtyrka')!;
const chunks = await Bun.file(path + '/chunks.json').json();
const drive = await Bun.file(path + '/drive.json').json();
const routes = new Routes(audit, chunks.chunks, readBridges(drive.bridges), chunks.tileSize);
const trees = await Bun.file(path + '/trees.json').json();
for (const [x, y, z] of trees.trees) routes.obstacle('TREE', x, z, y, y + 4);
// The remaining boxes are barriers, curbs, porches and other non-buildings.
const world = await Bun.file(path + '/world.json').json();
if (world.buildingIds.length !== drive.buildings.length) throw Error('Building IDs out of sync');
const houses = drive.buildings.filter((_: unknown, i: number) => world.buildingIds[i] != null);
for (const row of [...houses, ...drive.regionBuildings]) {
  const [x, z, , , u, v, , , low, high] = row;
  routes.obstacle('BUILDING', (x + u) / 2, (z + v) / 2, low, high);
}
for (const [, points] of [...drive.roads, ...drive.regionRoads])
  routes.add('okhtyrka', points, undefined, false);
if (!chunks.chunks.length || !drive.roads.length || !drive.regionRoads.length)
  throw Error('Incomplete Okhtyrka package');
for (const [name, pack] of Object.entries(surveyPackages)) {
  const path = paths.get(name)!;
  const index = await Bun.file(path + '/index.json').json();
  const art = await Bun.file(path + '/art/index.json').json();
  const crossings = await Bun.file(path + '/rail-crossings.json').json();
  if (
    art.version !== 1 ||
    !art.rules.railways ||
    !index.tiles.length ||
    new Set(index.tiles).size !== index.tiles.length
  )
    throw Error(`Invalid survey index ${name}`);
  if (!routes.add(name, index.route, pack)) throw Error(`Route to ${name} misses seam`);
  for (const access of Object.values(index.access ?? {}))
    routes.add(name, access as [number, number][], pack);
  for (const key of index.tiles) {
    if (!/^-?\d+_-?\d+$/.test(key)) throw Error(`Invalid tile ${name}/${key}`);
    const [x, z] = key.split('_').map(Number);
    const [a, b, c, d] = surveyLandCutout(pack, x * 1000, z * 1000);
    if (a >= c || b >= d) continue;
    const tile = new TileAudit(audit, name, key);
    const height = await survey(tile, path, pack, art.rules, crossings);
    routes.run(tile, (x, z) => {
      const y = height(x, z);
      return y === null ? null : { y, kind: 'survey' };
    });
  }
  console.log(
    `${name}: ${audit.counts[name + ':tiles']} tiles, ${audit.counts[name + ':probes']} probes`,
  );
}
const region = regionVillages(
  world.places,
  drive.regionTerrain,
  await Bun.file(path + '/region-sources.json').json(),
);
for (const chunk of chunks.chunks) {
  const tile = new TileAudit(audit, 'okhtyrka', chunk.id);
  routes.run(
    tile,
    await city(tile, path + '/' + chunk.glb, chunk.glb.startsWith('region-') ? region : undefined),
  );
}
routes.finish();
for (const p of world.places) {
  if (p.kind === 'village') audit.counts[`okhtyrka:village:${p.name}`] ??= 0;
}
const villages = Object.fromEntries(
  [...paths.keys()].map(name => [name, villageSummary(audit, name)]),
);
console.log('Village wall coverage:', villages);
if (JSON.stringify(hashes()) !== JSON.stringify(packages) || rules() !== code)
  throw Error('Packages or code changed during validation; run map:quality again');
const { counts, issues, failures } = audit;
const temp = `${report}.${process.pid}`;
await Bun.write(
  temp,
  JSON.stringify(
    { version: 1, world: chunks.world, packages, code, counts, villages, issues, failures },
    null,
    2,
  ),
);
renameSync(temp, report);
console.log(counts);
for (const i of issues.filter(i => i.critical).slice(0, 20))
  console.error(
    `${i.code}: ${i.pack}/${i.tile} (${i.x.toFixed(2)}, ${i.z.toFixed(2)}) ${i.actual} vs ${i.expected}`,
  );
console.log(`Map quality: ${failures} failures; see ${report}`);
if (failures) process.exitCode = 1;
