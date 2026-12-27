// Pull optional external Cars sources, or review edits against the World module.
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { $ } from 'bun';
import { worldRoot } from './world-paths';

const [action, ...args] = Bun.argv.slice(2);
if (action === 'review') {
  const script = resolve(worldRoot, 'map/generator/world_review.py');
  process.exit(Bun.spawnSync(['python3', '-B', script, ...args], {
    stdio: ['inherit', 'inherit', 'inherit'],
  }).exitCode);
}
if (action !== 'pull') throw new Error('Expected pull or review');

const revision = 'cd787e3536ad953613c7f920501a67188bef2f4e';
const dir = resolve(import.meta.dir, '..', '.cache', 'packages', 'cars', revision);
if (!existsSync(dir)) {
  mkdirSync(dir, { recursive: true });
  await $`git -C ${dir} init -q`;
}
if (!existsSync(resolve(dir, '.git/index'))) {
  await $`git -C ${dir} fetch -q --depth 1 https://github.com/vovche/cars.git ${revision}`;
  await $`git -C ${dir} checkout -q --detach ${revision}`;
}
const head = (await $`git -C ${dir} rev-parse HEAD`.text()).trim();
if (head !== revision || (await $`git -C ${dir} status --porcelain`.text()).trim()) {
  throw new Error('Unexpected revision or local changes in ' + dir);
}
console.log('cars', dir);
