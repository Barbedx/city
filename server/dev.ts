// `bun run dev:server`: the Worker on this machine, in the emulated runtime of local/, on
// http://localhost:41063 — without the game, without Cloudflare, an account or a download.
//   ORIGINS=http://localhost:41060,http://localhost:41061   the game addresses that may ask (default: the two local ones)
//   STATS_KEY=...                                          opens GET /api/report; without it the report stays closed
//   TG_BOT_TOKEN, TG_CHAT_ID, TG_WEBHOOK_SECRET            the optional Telegram bridge. Leave them out offline:
//                                                          with them the chat calls api.telegram.org, the only
//                                                          thing here that leaves the machine
//   CITY_SERVER_PORT=41063                                 another port
// The objects keep their SQLite files in .cloudflare/local/ (ignored by git): delete it for a clean start.
// Alarms run by timer, as on Cloudflare. What the emulation is not: README.md.
import { join } from 'node:path';
import { BINDINGS } from './bindings';
import { type Pending, installShim, LocalRuntime } from './local/runtime';

installShim();
const worker = await import('./src/index');

const PORT = Number(process.env.CITY_SERVER_PORT ?? 41063);
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const runtime = new LocalRuntime({
  worker,
  bindings: BINDINGS,
  storage: join(import.meta.dir, '.cloudflare/local'),
  vars: {
    ORIGINS: process.env.ORIGINS ?? 'http://localhost:41060,http://localhost:41061',
    STATS_KEY: process.env.STATS_KEY,
    ADMIN_KEY: process.env.ADMIN_KEY,
    TG_BOT_TOKEN: process.env.TG_BOT_TOKEN,
    TG_CHAT_ID: process.env.TG_CHAT_ID,
    TG_WEBHOOK_SECRET: process.env.TG_WEBHOOK_SECRET,
  },
  alarm: (id, at) => {
    clearTimeout(timers.get(id));
    if (at !== null)
      timers.set(
        id,
        setTimeout(() => void runtime.fireAlarms(), Math.max(0, at - Date.now())),
      );
    else timers.delete(id);
  },
});

const server = Bun.serve<Pending>({
  port: PORT,
  hostname: '127.0.0.1',
  fetch: (request, server) => runtime.fetch(request, server),
  websocket: runtime.websocket,
});
const telegram = process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID;
console.log(
  `city-server: http://localhost:${server.port}/  (emulated Cloudflare runtime, objects in server/.cloudflare/local/)`,
);
console.log(
  `city-server: origins ${runtime.env.ORIGINS}; report ${process.env.STATS_KEY ? 'open' : 'closed (no STATS_KEY)'}; Telegram ${telegram ? 'ON — it calls api.telegram.org' : 'off'}`,
);
console.log(
  `city-server: with the game:  VITE_ROOM_SERVER=http://localhost:${server.port} VITE_STATS_URL=http://localhost:${server.port}/api/stats bun run dev`,
);
console.log(
  'city-server: with the game offline:  ... bun run dev:offline   (and ORIGINS as above)',
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    for (const timer of timers.values()) clearTimeout(timer);
    server.stop(true);
    runtime.close();
    process.exit(0);
  });
