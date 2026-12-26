// Optional source checkouts. Normal City builds and offline play never fetch them.
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { $ } from 'bun';

const pins = {
  cars: 'cd787e3536ad953613c7f920501a67188bef2f4e',
  world: 'ea47ab495545a3955dfc8b5ec6c6d32ef36d9511',
  'world-builder': 'ed07cc02115de8c2c83be720c3f58323487645fc',
};
const root = resolve(import.meta.dir, '..', '.cache', 'packages');
const [action, ...args] = Bun.argv.slice(2);
if (action !== 'pull' && action !== 'review') throw new Error('Expected pull or review');
for (const [name, revision] of Object.entries(pins)) {
  if (action === 'review' && name !== 'world') continue;
  const dir = resolve(root, name, revision);
  if (!existsSync(dir)) {
    if (action !== 'pull') throw new Error('Run bun run packages:pull first');
    mkdirSync(dir, { recursive: true });
    await $`git -C ${dir} init -q`;
  }
  if (action === 'pull' && !existsSync(resolve(dir, '.git/index'))) {
    const url = 'https://github.com/vovche/' + name + '.git';
    await $`git -C ${dir} fetch -q --depth 1 ${url} ${revision}`;
    await $`git -C ${dir} checkout -q --detach ${revision}`;
  }
  const head = (await $`git -C ${dir} rev-parse HEAD`.text()).trim();
  if (head !== revision || (await $`git -C ${dir} status --porcelain`.text()).trim()) {
    throw new Error('Unexpected revision or local changes in ' + dir);
  }
  if (action === 'review') {
    const script = resolve(dir, 'map/generator/world_review.py');
    process.exit(
      Bun.spawnSync(['python3', '-B', script, ...args], {
        stdio: ['inherit', 'inherit', 'inherit'],
      }).exitCode,
    );
  }
  console.log(name, dir);
}
