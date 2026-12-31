import { mkdirSync, chmodSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ServerWebSocket } from 'bun';
import { offline } from '../../../scripts/offline';
import { ask } from './claude';
import { local, socket, host, port, gamePort } from './local';
import { validCall } from './protocol';

if (offline()) throw Error('City Agent is disabled offline.');
const cwd = resolve(import.meta.dir, '../..');
const origin = `http://${host}:${gamePort}`;
const token = crypto.randomUUID();
type Peer = ServerWebSocket<{ mode: string; job?: AbortController }>;
let active: Peer | undefined;
const pending = new Map<string, (result: Response) => void>();
const send = (ws: Peer, data: unknown) => ws.send(JSON.stringify(data));
const bridge = Bun.serve<{ mode: string; job?: AbortController }>({
  hostname: host,
  port,
  fetch(req, server) {
    const mode = new URL(req.url).pathname.slice(1);
    if (
      req.headers.get('origin') !== origin ||
      req.headers.get('host') !== `${host}:${port}` ||
      req.headers.get('sec-websocket-protocol') !== token ||
      !['mcp', 'claude'].includes(mode)
    )
      return new Response(null, { status: 403 });
    if (active) return new Response(null, { status: 409 });
    if (!server.upgrade(req, { data: { mode }, headers: { 'Sec-WebSocket-Protocol': token } }))
      return new Response(null, { status: 400 });
  },
  websocket: {
    maxPayloadLength: 2_000_000,
    idleTimeout: 0,
    open(ws) {
      if (active) {
        ws.close();
        return;
      }
      active = ws;
    },
    close(ws) {
      ws.data.job?.abort();
      if (active !== ws) return;
      active = undefined;
      for (const finish of pending.values()) finish(new Response('Disconnected', { status: 503 }));
    },
    async message(ws, raw) {
      if (active !== ws || typeof raw !== 'string') return;
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        return;
      }
      if (ws.data.mode === 'mcp') {
        if (typeof data?.id === 'string' && typeof data.result === 'string')
          pending.get(data.id)?.(new Response(data.result, { status: data.error ? 400 : 200 }));
        return;
      }
      if (
        ws.data.job ||
        typeof data?.message !== 'string' ||
        data.message.length > 64000 ||
        (data.image !== undefined &&
          (typeof data.image !== 'string' || !/^[a-zA-Z0-9+/]+=*$/.test(data.image)))
      )
        return void send(ws, { error: 'Перевірте розмір повідомлення.' });
      const job = (ws.data.job = new AbortController());
      const timer = setTimeout(() => job.abort(), 120000);
      try {
        const result = await ask(data.message, data.image, job.signal, text =>
          send(ws, { delta: text }),
        );
        send(ws, { answer: result });
      } catch {
        send(ws, {
          error: 'Claude Code не відповів. Перевірте встановлення й авторизацію в терміналі.',
        });
      } finally {
        clearTimeout(timer);
        ws.data.job = undefined;
      }
    },
  },
});
// Only local processes running as this user can reach the stdio relay.
mkdirSync(local, { recursive: true, mode: 0o700 });
chmodSync(local, 0o700);
rmSync(socket, { force: true });
const relay = Bun.serve({
  unix: socket,
  maxRequestBodySize: 64000,
  async fetch(req) {
    const data = await req.json().catch(() => null);
    if (!validCall(data?.name, data?.args)) return new Response('Invalid call', { status: 400 });
    const ws = active;
    if (ws?.data.mode !== 'mcp' || pending.size >= 8)
      return new Response('Open Agent in MCP mode in one game tab.', { status: 503 });
    const id = crypto.randomUUID();
    return new Promise<Response>(resolve => {
      const timer = setTimeout(
        () => pending.get(id)?.(new Response('Game timed out', { status: 504 })),
        10000,
      );
      pending.set(id, response => {
        clearTimeout(timer);
        pending.delete(id);
        resolve(response);
      });
      send(ws, { id, ...data });
    });
  },
});
const vite = Bun.spawn(['bun', 'run', 'dev', '--host', host, '--port', String(gamePort)], {
  cwd,
  env: {
    ...process.env,
    VITE_CITY_AGENT: token,
    VITE_STATS_URL: '',
    VITE_OPERATIONS_URL: '',
    VITE_ROOM_SERVER: '',
    VITE_STUN_SERVER: '',
    VITE_RADIO_STREAMS: '0',
  },
  stdio: ['inherit', 'inherit', 'inherit'],
});
console.log(`City Agent: ${origin}/drive or ${origin}/build · Alt+A`);
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => vite.kill());
process.exitCode = await vite.exited;
active?.data.job?.abort();
await Promise.all([relay.stop(true), bridge.stop(true)]);
