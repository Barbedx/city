// `bun run check`: every fast check of the repository, in parallel. Failures print their output at the end.
//   bun scripts/check.ts          app and server (format, types, unit tests) + map sources, edits and tiler tests
//   bun scripts/check.ts map      everything about the map, with the Python generator tests (needs uv)
//   bun scripts/check.ts client   the game without the server: app format, types, unit tests + the map tasks
//   bun scripts/check.ts server   the server without the game: its format, types and tests (needs app/node_modules)
// `--offline` (scripts/offline.ts): a missing node_modules is an error, not `bun install`.
import { existsSync, readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { ensureInstalled } from './offline';
import { worldBuilder, worldRoot } from './world-paths';

const ROOT = resolve(import.meta.dir, '..');
const APP = join(ROOT, 'app');
const MAP = join(worldBuilder, 'map');
const SERVER = join(ROOT, 'server');
const UNIT_SHARDS = Math.min(4, availableParallelism());

type Task = { name: string; cwd: string; cmd: string[] };

const scope = process.argv[2];
const mapAvailable =
  existsSync(join(MAP, 'generator/build_data.py')) && existsSync(join(worldRoot, 'map/inputs/osm.json'));
const withMap = scope !== 'server' && mapAvailable;
if (scope === 'map' && !mapAvailable) {
  console.error('Set WORLD_ROOT and WORLD_BUILDER_ROOT to the Okhtyrka checkouts');
  process.exit(2);
}
if (!withMap && scope !== 'server') console.log('Map checks skipped. World and World Builder are optional for City.');

const withClient = scope !== 'server';
try {
  if (scope !== 'map') ensureInstalled(APP);
  if (withMap) ensureInstalled(MAP);
} catch (e) {
  console.error(`${e instanceof Error ? e.message : e}`);
  process.exit(1);
}

const uv = ['uv', 'run', '-q', '--no-project', '--python', '3.12', '--with-requirements', 'requirements.txt'];

const mapTasks: Task[] = [
  { name: 'map sources', cwd: MAP, cmd: ['python3', '-B', 'generator/sources.py'] },
  { name: 'map assets', cwd: MAP, cmd: ['python3', '-B', 'generator/assets.py', '--check'] },
  { name: 'map edits', cwd: MAP, cmd: ['python3', '-B', 'generator/edits.py', 'check'] },
  { name: 'map tiler tests', cwd: MAP, cmd: ['bun', 'test', './tests'] },
];
const generatorTasks: Task[] = [
  { name: 'map undefined names', cwd: MAP, cmd: ['python3', '-B', 'tests/undefined_names.py'] },
  {
    name: 'map generator tests',
    cwd: MAP,
    cmd: [...uv, '--with', 'pytest==8.4.2', '--with', 'pytest-xdist==3.8.0', 'python', '-B', '-m', 'pytest', '-q', '-n', '4', '-p', 'no:cacheprovider', 'tests'],
  },
];

function clientTasks(): Task[] {
  const files = readdirSync(join(APP, 'tests/unit')).filter(name => name.endsWith('.test.ts'));
  const shards = Array.from({ length: UNIT_SHARDS }, (_, i) =>
    files.filter((_, index) => index % UNIT_SHARDS === i).map(name => `./tests/unit/${name}`),
  );
  return [
    { name: 'app format', cwd: APP, cmd: ['bunx', 'prettier', '--check', '--log-level', 'warn', '.'] },
    { name: 'app types', cwd: APP, cmd: ['bunx', 'tsc', '-p', 'tsconfig.json'] },
    ...shards.map((shard, i) => ({ name: `app unit tests ${i + 1}/${UNIT_SHARDS}`, cwd: APP, cmd: ['bun', 'test', ...shard] })),
  ];
}

// The server has no packages of its own: it borrows the tools of the game (app/node_modules).
function serverTasks(): Task[] {
  return [
    { name: 'server format', cwd: APP, cmd: ['bunx', 'prettier', '--check', '--log-level', 'warn', '../server/{src,tests,local}/**/*.ts', '../server/*.ts'] },
    { name: 'server types', cwd: APP, cmd: ['bunx', 'tsc', '-p', '../server/tsconfig.json'] },
    { name: 'server tests', cwd: SERVER, cmd: ['bun', 'test', './tests'] },
  ];
}

async function run(task: Task): Promise<string | null> {
  const started = Date.now();
  const proc = Bun.spawn(task.cmd, {
    cwd: task.cwd,
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ...process.env, WORLD_ROOT: worldRoot, CITY_ROOT: ROOT, PYTHONDONTWRITEBYTECODE: '1' },
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const text = `${out}\n${err}`;
  const counts = [...text.matchAll(/^\s*(\d+ (?:pass|skip|fail))$/gm)].map(match => match[1]).join(', ');
  const pytest = /^\d+ .*(?:passed|failed).*$/m.exec(text)?.[0] ?? '';
  console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${task.name} ${((Date.now() - started) / 1000).toFixed(1)} s ${counts}${pytest}`);
  return code === 0 ? null : `\n--- ${task.name}\n${interesting(text)}`;
}

/** Test runners print every file; keep what is around the failures. */
function interesting(text: string): string {
  const lines = text.split('\n').filter(line => !line.startsWith('BJS - '));
  const marks = lines.flatMap((line, i) => (/^\(fail\)|error:|Error:|FAILED|^E /.test(line) ? [i] : []));
  if (!marks.length) return lines.slice(-40).join('\n');
  return lines.filter((_, i) => marks.some(mark => i >= mark - 6 && i <= mark + 14)).slice(0, 200).join('\n');
}

const tasks =
  scope === 'map'
    ? [...mapTasks, ...generatorTasks]
    : [...(withClient ? clientTasks() : []), ...serverTasks(), ...(withMap ? mapTasks : [])];
const failures = (await Promise.all(tasks.map(run))).filter(Boolean);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
