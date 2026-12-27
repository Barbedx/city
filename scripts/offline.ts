// `--offline` on the command line or CITY_OFFLINE=1 in the environment: the command installs nothing,
// downloads nothing and the page it starts calls no outside service. What is missing is named, so it is
// provisioned once while online (README → «Без інтернету»).
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

export const offline = (argv: string[] = process.argv, env = process.env): boolean =>
  argv.includes('--offline') || env.CITY_OFFLINE === '1';

/** `bun install --frozen-lockfile` in `dir` once; offline, a missing folder is an error, not a download. */
export function ensureInstalled(dir: string): void {
  if (existsSync(join(dir, 'node_modules'))) return;
  if (offline())
    throw new Error(
      `${relative(process.cwd(), dir) || '.'}/node_modules is missing: run \`bun install --frozen-lockfile\` there once, with internet`,
    );
  const r = Bun.spawnSync(['bun', 'install', '--frozen-lockfile'], {
    cwd: dir,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  if (r.exitCode !== 0) throw new Error(`bun install failed in ${dir} (${r.exitCode})`);
}
