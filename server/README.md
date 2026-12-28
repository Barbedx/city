# city-server

The Cloudflare Worker beside the game: anonymous statistics (`/api/stats`, the report `/stats`),
rooms for friends (`/api/rooms`, `/ws/<slug>`) and the global chat (`/api/chat`, `/ws/chat`) with an
optional Telegram bridge. The game is static files and works without it; nothing here serves the game.

| Folder               | What                                                                        |
| -------------------- | --------------------------------------------------------------------------- |
| `src/index.ts`      | the Worker: routes, CORS by `ORIGINS`, limits, the report behind `STATS_KEY` |
| `src/*-object.ts`   | the Durable Objects `Stats`, `Room`, `GlobalChat` (hibernation API)          |
| `src/*.ts`          | the rules, with no Cloudflare in them: `room.ts`, `chat.ts`, `stats-store.ts` |
| `tests/`            | `bun test`: the rules with stubbed objects, and `local-runtime.test.ts`: the Worker end to end |
| `local/`            | the emulated runtime of `bun run dev:server` and of that test                |
| `build.ts`          | the bundle for `cf deploy --prebuilt`; `bindings.ts` is the one table of bindings |
| `dev.ts`            | `bun run dev:server`                                                         |

## Run it alone

```bash
bun run dev:server        # http://localhost:41063 — the game is not needed, nothing is downloaded
bun run test:server       # bun test in this folder: under a second, no network
bun run check:server      # format, types, tests; needs app/node_modules for the tools (bun install there once)
```

`dev:server` serves the Worker on `127.0.0.1:41063` (`CITY_SERVER_PORT`) in an emulated Cloudflare
runtime: one Bun process with the Worker's own classes, Durable Objects over `bun:sqlite`, alarms by
timer, WebSocket hibernation over Bun's sockets. The objects keep their SQLite files in
`.cloudflare/local/` (ignored by git): delete the folder for a clean start.

Environment of `dev:server`:

| Variable        | Meaning                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------- |
| `ORIGINS`       | addresses of the game that may ask, comma-separated. Default `http://localhost:41060,http://localhost:41061` |
| `STATS_KEY`     | 16+ characters; opens `GET /api/report` with `Authorization: Bearer …`. Without it the report answers 503 |
| `TG_BOT_TOKEN`, `TG_CHAT_ID`, `TG_WEBHOOK_SECRET` | the optional Telegram bridge. **Leave them out offline**: with them every web chat message calls `api.telegram.org`, the only thing here that leaves the machine |
| `CITY_SERVER_PORT` | another port (41063 by default; this repository owns 41060–41069)                      |

Nothing else is fetched or installed. The Worker's own code calls `fetch` only in `tg-bridge.ts`.

## Run it with the game on one machine

```bash
bun run dev:server                                           # terminal 1
VITE_ROOM_SERVER=http://localhost:41063 \
VITE_STATS_URL=http://localhost:41063/api/stats \
VITE_STUN_SERVER= bun run dev                                # terminal 2 (bun run dev:offline without internet)
```

`VITE_ROOM_SERVER` names the room server (default: the production Worker), `VITE_STATS_URL` the
statistics (default: production), `VITE_STUN_SERVER` the STUN server that lets players find each
other directly (default: Google's). Empty values switch them off: no statistics are collected, no
room can be made, no STUN is asked. With a local room server set `VITE_STUN_SERVER=` (empty): the
direct way then stays on the machine or the LAN, and what it cannot carry goes through the room
server, as for any player without WebRTC. `ORIGINS` of the server must contain the address the game
is opened from (`http://localhost:41060` for `bun run dev`).

## What is verified, and what the emulation is not

`bun test` here runs two kinds of tests:

- `stats.test.ts`, `room.test.ts`, `chat.test.ts`: the rules and the Worker's routing with the
  objects stubbed by hand, as before.
- `local-runtime.test.ts`: the Worker end to end through the emulated runtime over real HTTP and
  WebSocket connections on this machine — a room of two friends through the `Room` object and its
  SQLite storage, the `Room` object woken with the same sockets (a sleep), the chat over HTTP and
  a socket, statistics added up by their alarm, the report behind its key, and `fetch` replaced so
  that every call to the outside is counted: none, except the Telegram bridge when configured.

The emulation reproduces the API the Worker uses (`cloudflare.d.ts`): `storage.sql`, the key-value
storage, `transactionSync`, the alarm, `acceptWebSocket`/`getWebSockets` with attachments, the
auto-answer, `blockConcurrencyWhile`, events of one object one after another, and the bindings
`STATS`/`ROOMS`/`CHAT` of `bindings.ts`. It does **not** reproduce:

- workerd and its limits (CPU time, memory, request size, the daily quotas of the free plan);
- isolation: every object is a class instance in one process, a crash takes the dev server down;
- hibernation itself: a "sleep" in the test throws the instance away and keeps sockets and storage,
  but no process is restarted and no socket is serialised;
- the edge: one machine, one region, no `cf-connecting-ip` from Cloudflare (the dev server writes
  the peer address there), no TLS, no WAF;
- the real timing of alarms and the exact order of events between different objects.

What runs on Cloudflare is the bundle of `build.ts` (`bun run build` here is not needed: `bun
server/build.ts`), checked with `cf deploy --prebuilt --dry-run` before the owner deploys. The
local runtime is for development and tests; a deploy is the owner's word (AGENTS.md).

[City administration](admin.md) · [Адміністрування «Міста-героя»](admin.uk.md)

## Deploy

Unchanged: `bun server/build.ts` writes `.cloudflare/output/v0`, `cf deploy --prebuilt --dry-run`
checks it. `ORIGINS` of the bundle comes from the environment of the build (default: the production
site). Secrets (`STATS_KEY`, `ADMIN_KEY`, `TG_*`) live in Cloudflare, never here.
