// `bun run dev`: a clean clone to a running city. Installs, fetches the map, starts Vite.
//   bun run dev           as above
//   bun run dev:offline   installs and downloads nothing (scripts/offline.ts); the page speaks to nobody
//                         unless told to: statistics are off, rooms and STUN are empty (VITE_STATS_URL,
//                         VITE_OPERATIONS_URL, VITE_ROOM_SERVER, VITE_STUN_SERVER name other values; README → «Без інтернету»).
import { resolve } from 'node:path';
import { ensureInstalled, offline } from './offline';

const ROOT = resolve(import.meta.dir, '..');
const isOffline = offline();

function run(cmd: string[], cwd: string, env: Record<string, string> = {}): void {
  const r = Bun.spawnSync(cmd, {
    cwd: resolve(ROOT, cwd),
    stdio: ['inherit', 'inherit', 'inherit'],
    env: { ...process.env, ...env },
  });
  if (r.exitCode !== 0) process.exit(r.exitCode ?? 1);
}

try {
  ensureInstalled(resolve(ROOT, 'app'));
  run(['bun', 'scripts/map.ts', 'pull', '--keep-local', ...(isOffline ? ['--offline'] : [])], '.');
} catch (e) {
  console.error(`city: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
console.log('\ncity: http://localhost:41060/  (/drive, /fly, /build, /cars, /humans)');
if (isOffline) {
  console.log(
    process.env.VITE_STATS_URL
      ? 'city: offline; statistics go to VITE_STATS_URL\n'
      : 'city: offline; statistics are off (VITE_STATS_URL is empty)\n',
  );
  console.log(
    process.env.VITE_ROOM_SERVER
      ? `city: rooms go to ${process.env.VITE_ROOM_SERVER}${process.env.VITE_STUN_SERVER === '' ? ' without STUN' : ''}\n`
      : 'city: rooms are off (VITE_ROOM_SERVER is empty); with the local server: bun run dev:server\n',
  );
}
run(
  ['bun', 'run', 'dev'],
  'app',
  isOffline
    ? {
        VITE_RADIO_STREAMS: '0',
        VITE_STATS_URL: process.env.VITE_STATS_URL ?? '',
        VITE_OPERATIONS_URL: process.env.VITE_OPERATIONS_URL ?? '',
        VITE_ROOM_SERVER: process.env.VITE_ROOM_SERVER ?? '',
        VITE_STUN_SERVER: process.env.VITE_STUN_SERVER ?? '',
      }
    : {},
);
