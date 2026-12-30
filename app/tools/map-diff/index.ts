// Reports differences, not a publication decision. Never rebuild or install a package here.
import { mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { root } from '../map-inventory/input';
import { compare, totals, possibleMoves, SEARCH_M, type Change } from './compare';
import { annotate } from './evidence';
import { fileDiff, sha256, snapshot } from './package';

const usage = `bun run map:diff <candidate-dir> <candidate-street.json> [--base <baseline-dir> --base-street <street.json>] [--radius <metres>] [--inventory <inventory.json>]`;
function run() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      base: { type: 'string' },
      'base-street': { type: 'string' },
      inventory: { type: 'string' },
      radius: { type: 'string', default: '1000' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) return console.log(usage);
  const radius = Number(values.radius);
  if (
    positionals.length !== 2 ||
    !Number.isFinite(radius) ||
    radius <= 0 ||
    !!values.base !== !!values['base-street']
  )
    throw Error(usage);
  const libraryBytes = readFileSync(join(root, 'app/public/assets/things/things.json'));
  const library = JSON.parse(libraryBytes.toString());
  const base = snapshot(
    values.base ?? join(root, 'app/public/okhtyrka'),
    values['base-street'] ?? join(root, 'app/public/assets/things/street.json'),
    library,
  );
  const next = snapshot(positionals[0]!, positionals[1]!, library);
  const focus = { x: base.spawn.x, z: base.spawn.z, radius };
  if (!Number.isFinite(focus.x) || !Number.isFinite(focus.z)) throw Error('Missing baseline spawn');
  const changes: Change[] = [];
  const layers = Object.fromEntries(
    Object.entries(base.layers).map(([name, rows]) => {
      const { changes: diff, ...counts } = compare(name, rows, next.layers[name]!, focus);
      changes.push(...diff);
      return [name, { ...counts, ...totals(diff), centre: totals(diff.filter(c => c.centre)) }];
    }),
  );
  const inventory = values.inventory ? readFileSync(values.inventory) : undefined;
  const observations = inventory
    ? annotate(JSON.parse(inventory.toString()), base, changes)
    : undefined;
  const files = fileDiff(base, next);
  const identity = ({ world, street, files }: typeof base) => ({
    world,
    street,
    package: sha256(
      Buffer.from(
        JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
      ),
    ),
  });
  const report = {
    version: 1,
    baseline: identity(base),
    candidate: identity(next),
    focus,
    library: sha256(libraryBytes),
    inventory: inventory && sha256(inventory),
    observations,
    streetHints: { searchM: SEARCH_M, possibleMoves: possibleMoves(changes) },
    layers,
    changes,
    files,
  };
  const out = join(root, '.cache/map-diff.json');
  const temp = `${out}.${process.pid}.tmp`;
  mkdirSync(join(root, '.cache'), { recursive: true });
  try {
    writeFileSync(temp, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    renameSync(temp, out);
  } finally {
    rmSync(temp, { force: true });
  }
  console.log(`${base.world} → ${next.world} | centre: ${radius} m around ${focus.x}, ${focus.z}`);
  console.log('Layer: unchanged / baseline → candidate | +added -removed ~changed ?ambiguous');
  for (const [name, s] of Object.entries(layers))
    console.log(
      `${name}: ${s.same} / ${s.before} → ${s.after} | +${s.added} -${s.removed} ~${s.changed} ?${s.ambiguous}`,
    );
  const { centre, ...street } = layers.street!;
  console.log('Street (all):', street, 'centre:', centre);
  console.log(
    `Possible street moves within ${SEARCH_M} m (not confirmed): ${report.streetHints.possibleMoves.length}`,
  );
  for (const c of changes)
    if (c.evidence || (c.layer === 'street' && c.key.startsWith('summer-tent/')))
      console.log(
        c.evidence?.join(',') ?? c.key,
        c.kind,
        c.fields.join(','),
        c.before[0]?.value.paint ?? '-',
        '→',
        c.after[0]?.value.paint ?? '-',
      );
  console.log(
    `${files.length} package file differences (bytes, not proof of visible change). ${inventory ? 'Inventory linked.' : 'No inventory supplied.'} Review: ${out}`,
  );
}
try {
  run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
