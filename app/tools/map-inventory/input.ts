import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Inventory } from '../../src/build/inventory';

export const root = resolve(import.meta.dir, '../../..');
export const sources: Inventory['sources'] = {};
function bytes(file: string) {
  const data = readFileSync(resolve(root, file));
  const sha256 = createHash('sha256').update(data).digest('hex');
  sources[file] = { sha256, commits: [], prs: [] };
  return data;
}
export const read = (file: string) => bytes(file).toString();
export function fingerprint(file: string) {
  bytes(file);
  return sources[file]!.sha256;
}
export const json = (file: string) => JSON.parse(read(file));
export const files = (pattern: string) =>
  Array.from(new Bun.Glob(pattern).scanSync({ cwd: root, onlyFiles: true })).sort();

// Commit and PR numbers are evidence about a FILE, not proof of who placed any one object.
export function linkHistory(output: string, index: Inventory['sources']) {
  let commit = '',
    pr: number | undefined;
  for (const line of output.split('\n')) {
    if (line.startsWith('@')) {
      commit = line.slice(1, 41);
      const match = /(?:Merge pull request #|\(#)(\d+)\b/.exec(line);
      pr = match ? Number(match[1]) : undefined;
    } else {
      // World was removed from City and later imported under world/. --follow cannot cross the gap.
      const file = line.startsWith('map/') ? `world/${line}` : line;
      if (!Object.hasOwn(index, file)) continue;
      const entry = index[file]!;
      if (!entry.commits.includes(commit)) entry.commits.push(commit);
      if (pr && !entry.prs.includes(pr)) entry.prs.push(pr);
    }
  }
}
export function history() {
  const git = (...args: string[]) => {
    const proc = Bun.spawnSync(['git', ...args], { cwd: root });
    if (proc.exitCode !== 0) throw Error(proc.stderr.toString());
    return proc.stdout.toString().trim();
  };
  const head = git('rev-parse', 'HEAD');
  const paths = Object.keys(sources).filter(p => !p.startsWith('app/public/okhtyrka/'));
  const previous = paths.filter(p => p.startsWith('world/map/')).map(p => p.slice('world/'.length));
  linkHistory(
    git(
      'log',
      head,
      '--diff-merges=first-parent',
      '--format=@%H %s',
      '--name-only',
      '--',
      ...paths,
      ...previous,
    ),
    sources,
  );
  return {
    head,
    shallow: git('rev-parse', '--is-shallow-repository') === 'true',
    changed: git('status', '--porcelain', '--', ...paths)
      .split('\n')
      .filter(Boolean),
  };
}
