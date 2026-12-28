import { PROTOCOL_VERSION } from '../../app/src/net/protocol';
// The Worker end to end in the emulated runtime of ../local: real HTTP and WebSocket connections to a
// Bun server on this machine, the Worker's own Durable Object classes over bun:sqlite, alarms, and
// no call to the outside: `fetch` is replaced, and the one that the Telegram bridge would make is counted.
import { afterEach, expect, test } from 'bun:test';
import { BINDINGS } from '../bindings';
import { type Pending, installShim, LocalRuntime } from '../local/runtime';

installShim();
const worker = await import('../src/index');

const ORIGIN = 'http://localhost:41060';
const KEY = 'a-long-secret-for-tests';
/** Every address that is not this machine: counted, and answered as Telegram would, never reached. */
const outside: string[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: Request | string | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith('http://127.0.0.1:')) outside.push(url);
  return url.startsWith('http://127.0.0.1:') ? realFetch(input, init) : new Response('{}');
}) as typeof fetch;
/** Servers of the tests, closed after each. */
const servers: Array<() => void> = [];
afterEach(() => {
  for (const close of servers.splice(0)) close();
});

type Message = Record<string, unknown>;

async function start(vars: Record<string, string> = {}) {
  const runtime = new LocalRuntime({
    worker,
    bindings: BINDINGS,
    vars: { ORIGINS: ORIGIN, STATS_KEY: KEY, ...vars },
  });
  const server = Bun.serve<Pending>({
    port: 0,
    hostname: '127.0.0.1',
    fetch: (request, server) => runtime.fetch(request, server),
    websocket: runtime.websocket,
  });
  servers.push(() => {
    server.stop(true);
    runtime.close();
  });
  const base = `http://127.0.0.1:${server.port}`;
  const post = (path: string, body: string, headers: Record<string, string> = {}) =>
    fetch(base + path, {
      method: 'POST',
      body,
      headers: { origin: ORIGIN, 'content-length': String(Buffer.byteLength(body)), ...headers },
    });
  const room = async (): Promise<{ slug: string; code: string; key: string }> => {
    const made = await post(
      '/api/rooms',
      JSON.stringify({ mode: 'peace', time: 'day', weather: 'clear', map: 'M1' }),
    );
    expect(made.status).toBe(200);
    return (await made.json()) as { slug: string; code: string; key: string };
  };
  return { runtime, base, post, room };
}

interface Client {
  ws: WebSocket;
  got: Message[];
  /** Text out; what is said before the connection is open waits for it, as a browser page would. */
  say(text: string): void;
  /** The next message that fits; the auto-answer of the hibernation API is not JSON and is not listed. */
  wait<T extends Message>(pred: (m: Message) => boolean): Promise<T>;
}
function open(url: string): Client {
  // A browser cannot set the Origin of a WebSocket; the Worker reads it, so the client of the test does.
  // Bun's client takes headers; the DOM type of the constructor does not know that.
  const ws = new WebSocket(url, { headers: { origin: ORIGIN } } as unknown as string[]);
  ws.binaryType = 'arraybuffer';
  const opened = new Promise<void>(resolve => ws.addEventListener('open', () => resolve()));
  // What is said before the connection is open waits for it, as a browser page would.
  const say = (text: string): void =>
    void (ws.readyState === 1 ? ws.send(text) : opened.then(() => ws.send(text)));
  const got: Message[] = [];
  const waiting: Array<{ pred: (m: Message) => boolean; resolve: (m: Message) => void }> = [];
  ws.addEventListener('message', ({ data }) => {
    if (typeof data !== 'string') return;
    let msg: Message;
    try {
      msg = JSON.parse(data) as Message;
    } catch {
      return;
    }
    got.push(msg);
    const ready = waiting.findIndex(w => w.pred(msg));
    if (ready >= 0) waiting.splice(ready, 1)[0]!.resolve(msg);
  });
  return {
    ws,
    say,
    got,
    async wait<T extends Message>(pred: (m: Message) => boolean): Promise<T> {
      const found = got.find(pred);
      if (found) return found as T;
      return new Promise<T>((resolve, reject) => {
        waiting.push({ pred, resolve: resolve as (m: Message) => void });
        setTimeout(() => reject(new Error(`no message in 3 s; got ${JSON.stringify(got)}`)), 3000);
      });
    },
  };
}
const send = (client: Client, message: object): void => client.say(JSON.stringify(message));
const HELLO = { t: 'hello', v: PROTOCOL_VERSION, nick: 'Їжак', look: { body: 'youth' }, map: 'M1' };
const enter = (client: Client, hello: object): Promise<Message> => {
  send(client, hello);
  return client.wait(m => m.t === 'welcome' || m.t === 'refused');
};

test('a room of two friends over real sockets, through the Room object and its storage', async () => {
  const { base, post } = await start();
  const made = await post(
    '/api/rooms',
    JSON.stringify({ mode: 'peace', time: 'day', weather: 'clear', map: 'M1' }),
  );
  expect(made.status).toBe(200);
  expect(made.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  const info = (await made.json()) as { slug: string; code: string; key: string; name: string };
  expect(info.slug).toMatch(/^[a-z-]{3,60}$/);
  expect(info.code).toMatch(/^\d{4}$/);
  expect((await post('/api/rooms', '{}')).status).toBe(400);
  expect((await post('/api/rooms', '{}', { origin: 'https://other.example' })).status).toBe(403);

  const a = open(`${base.replace('http', 'ws')}/ws/${info.slug}`);
  const welcomeA = await enter(a, { ...HELLO, key: info.key });
  expect(welcomeA).toMatchObject({ t: 'welcome', you: 0 });
  expect((welcomeA.players as unknown[]).length).toBe(1);
  const b = open(`${base.replace('http', 'ws')}/ws/${info.slug}`);
  const welcomeB = await enter(b, { ...HELLO, nick: 'Лис', code: info.code });
  expect(welcomeB).toMatchObject({ t: 'welcome', you: 1 });
  expect((welcomeB.players as Array<{ id: number }>).map(p => p.id)).toEqual([0, 1]);
  await a.wait(m => m.t === 'player' && (m.player as { id: number }).id === 1);

  // The auto-answer of the hibernation API: "ping" is answered without an event for the object.
  const pong = new Promise<string>(resolve =>
    a.ws.addEventListener('message', ({ data }) => resolve(String(data))),
  );
  a.say('ping');
  expect(await pong).toBe('pong');
  expect(a.got.length).toBe(2);
  // A name that no room can have does not reach an object.
  const nobody = open(`${base.replace('http', 'ws')}/ws/nobody`);
  await Bun.sleep(100);
  expect(nobody.ws.readyState).toBe(3);
  expect(nobody.got).toEqual([]);
});

test('the Room object wakes with the same sockets: a sleep of its instance loses nobody', async () => {
  const { base, room, runtime } = await start();
  const info = await room();
  const a = open(`${base.replace('http', 'ws')}/ws/${info.slug}`);
  await enter(a, { ...HELLO, key: info.key });
  const b = open(`${base.replace('http', 'ws')}/ws/${info.slug}`);
  await enter(b, { ...HELLO, nick: 'Лис', key: info.key });
  // The object forgot its instance, as after a sleep on Cloudflare; the sockets and their links stay.
  runtime.sleep(`Room:${info.slug}`);
  send(a, { t: 'event', id: 7, e: { k: 'away', on: true } });
  expect(await b.wait(m => m.t === 'event')).toMatchObject({ by: 0, e: { k: 'away', on: true } });
  expect(await a.wait(m => (m.t === 'accepted' || m.t === 'denied') && m.id === 7)).toMatchObject({
    t: 'accepted',
  });
  // A wrong key is refused inside the socket: a browser cannot read why a handshake failed.
  const c = open(`${base.replace('http', 'ws')}/ws/${info.slug}`);
  expect(await enter(c, { ...HELLO, key: 'not-the-key' })).toMatchObject({ t: 'refused' });
});

test('the global chat: HTTP posts, history, the relay to sockets, and Telegram only when configured', async () => {
  const { base, post, runtime } = await start({
    TG_BOT_TOKEN: 'tok',
    TG_CHAT_ID: '-1001234567890',
  });
  const posted = await post('/api/chat', JSON.stringify({ nick: 'Іван', text: 'Доброго дня' }));
  expect(posted.status).toBe(201);
  expect(((await posted.json()) as { msg: { id: number } }).msg.id).toBe(1);
  expect(
    (await post('/api/chat', JSON.stringify({ nick: 'Іван', text: 'http://spam.site' }))).status,
  ).toBe(400);
  const history = await fetch(base + '/api/chat', { headers: { origin: ORIGIN } });
  expect(history.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  expect(((await history.json()) as { messages: unknown[] }).messages.length).toBe(1);
  expect(
    (await fetch(base + '/api/chat', { headers: { origin: 'https://evil.example' } })).status,
  ).toBe(403);

  const socket = open(`${base.replace('http', 'ws')}/ws/chat`);
  expect(((await socket.wait(m => m.t === 'history')).messages as unknown[]).length).toBe(1);
  send(socket, { t: 'send', nick: 'Аня', text: 'Йо' });
  expect(await socket.wait(m => m.t === 'msg')).toMatchObject({
    msg: { text: 'Йо', source: 'web' },
  });
  send(socket, { t: 'send', nick: 'Аня', text: 't.me/spam' });
  expect(await socket.wait(m => m.t === 'error')).toMatchObject({ why: 'invalid' });

  // Both web messages went towards Telegram (one through `waitUntil`): the only call that leaves.
  await runtime.idle();
  expect(outside.length).toBe(2);
  for (const url of outside)
    expect(url).toMatch(/^https:\/\/api\.telegram\.org\/bottok\/sendMessage$/);
  outside.length = 0;
});

test('statistics: a packet is taken, added up by the alarm of its object, shown with the key only', async () => {
  const { base, post, runtime } = await start();
  const packet = JSON.stringify({
    ...{ v: 1, build: 'dev', map: 'M1', device: 'desk', quality: 'high' },
    ...{ kind: 'open', page: 'start', visit: 'new', day: 0, from: 't.me', hour: 19 },
  });
  expect((await post('/api/stats', packet)).status).toBe(204);
  expect((await post('/api/stats', '{}')).status).toBe(400);
  expect((await post('/api/stats', packet, { origin: 'https://other.example' })).status).toBe(403);
  const day = new Date().toISOString().slice(0, 10);
  const report = (key: string) =>
    fetch(base + `/api/report?from=${day}&to=${day}`, {
      headers: { authorization: `Bearer ${key}` },
    });
  expect((await report('wrong')).status).toBe(401);
  // The packet waits in the inbox until the alarm of the object adds it up.
  await runtime.fireAlarms(Date.now() + 20 * 60_000);
  const shown = await report(KEY);
  expect(shown.status).toBe(200);
  const { periods } = (await shown.json()) as {
    periods: Array<{ counters: Record<string, number> }>;
  };
  expect(periods.at(-1)!.counters).toMatchObject({ opens: 1, packets: 1, 'visit:new': 1 });
  expect((await fetch(base + '/stats')).status).toBe(200);
});

test('nothing of the local runtime reaches the outside', () => {
  expect(outside).toEqual([]);
});

test('admin separates access, protects updates by revision, and publishes only requested settings', async () => {
  const adminKey = 'local-admin-test-only-with-32-characters';
  const { base, post, runtime } = await start({ ADMIN_KEY: adminKey });
  const admin = (path: string, method = 'GET', value?: unknown, key = adminKey) =>
    fetch(base + '/api/admin/' + path, {
      method,
      headers: { authorization: 'Bearer ' + key },
      body: value === undefined ? undefined : JSON.stringify(value),
    });
  expect((await admin('config', 'GET', undefined, KEY)).status).toBe(401);
  expect((await fetch(base + '/api/admin/config')).status).toBe(401);
  expect(
    (
      await fetch(base + '/api/admin/config', {
        headers: { origin: ORIGIN, authorization: 'Bearer ' + adminKey },
      })
    ).status,
  ).toBe(403);
  expect((await fetch(base + '/admin')).headers.get('content-security-policy')).toContain(
    "frame-ancestors 'none'",
  );

  const initial = await admin('config');
  expect(initial.headers.get('cache-control')).toBe('no-store');
  expect(await initial.json()).toMatchObject({ revision: 0, value: { quests: {}, cinema: [] } });
  const screening = {
    videoId: 'aBcDeFg-hiJ',
    title: 'Тестовий показ',
    note: 'Прем’єра',
    channel: 'Тест',
    from: '2027-01-01T12:00:00.000Z',
    to: '2027-01-01T13:00:00.000Z',
  };
  const config = { quests: { '2027-01-01': '12-27' }, cinema: [screening] };
  expect(
    (
      await admin('config', 'PUT', {
        revision: 0,
        value: { ...config, cinema: [screening, screening] },
      })
    ).status,
  ).toBe(400);
  const writes = await Promise.all([
    admin('config', 'PUT', { revision: 0, value: config }),
    admin('config', 'PUT', { revision: 0, value: config }),
  ]);
  expect(writes.map(r => r.status).sort()).toEqual([200, 409]);

  const code = 'a'.repeat(32);
  expect(
    (await admin('devices', 'PUT', { code, revision: 0, value: { stats: false } })).status,
  ).toBe(400);
  expect(
    (
      await admin('devices', 'PUT', {
        code,
        revision: 0,
        value: { physics: 'arcade', minimap: false },
      })
    ).status,
  ).toBe(200);
  runtime.sleep('Admin:admin');
  const game = (value: object) => post('/api/game/config', JSON.stringify(value));
  expect((await post('/api/game/config', '{}', { origin: 'https://another.example' })).status).toBe(
    403,
  );
  const paired = await game({ code });
  expect(paired.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  expect(await paired.json()).toEqual({ config, settings: { physics: 'arcade', minimap: false } });
  expect(await (await game({ code: 'b'.repeat(32) })).json()).toEqual({ config, settings: {} });
  expect(await (await game({})).json()).toEqual({ config, settings: {} });

  expect((await post('/api/chat', JSON.stringify({ nick: 'Іван', text: 'Вітаю' }))).status).toBe(
    201,
  );
  expect(await (await admin('chat')).json()).toMatchObject([{ nick: 'Іван', text: 'Вітаю' }]);
  const day = new Date().toISOString().slice(0, 10);
  expect(await (await admin('report?from=' + day + '&to=' + day)).json()).toHaveProperty('periods');
  expect((await admin('report?from=2026-02-31&to=2026-02-31')).status).toBe(400);
});

test('without an admin key the game gets a usable default and administration remains closed', async () => {
  const { base, post } = await start();
  expect((await fetch(base + '/api/admin/config')).status).toBe(503);
  expect(await (await post('/api/game/config', '{}')).json()).toEqual({
    config: { quests: {}, cinema: [] },
    settings: {},
  });
});

test('two local sockets exchange a checked street with a shared room epoch', async () => {
  const { base, room } = await start();
  const info = await room();
  const url = `${base.replace('http', 'ws')}/ws/${info.slug}`;
  const a = open(url);
  const first = await enter(a, { ...HELLO, key: info.key });
  const b = open(url);
  const other = await enter(b, { ...HELLO, key: info.key });
  expect(other.room).toEqual(first.room);
  for (const who of [a, b]) send(who, { t: 'seen', x: 4, z: 3, mode: 'foot' });
  send(b, { t: 'time', c: 1 });
  await b.wait(m => m.t === 'time');
  const state = {
    cars: [[0, 3, 2500, -1, 4294967295, 450, 9500, 900, 0, 0]],
    wrecks: [],
    people: [[1, 2, 3, 400, 1, 130, 0, 300, 0, 0, 0, 0, 0, 600, 450, 840, 0, 0, 0]],
  };
  const at = Date.now();
  send(a, { t: 'street', at, state });
  expect(await b.wait(m => m.t === 'street')).toEqual({ t: 'street', at, state, from: 0 });
});
