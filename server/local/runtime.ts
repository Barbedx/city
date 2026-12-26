// The Worker on this machine, without Cloudflare: `bun run dev:server` (dev.ts) serves it and
// tests/local-runtime.test.ts drives it. One Bun process stands in for the runtime: the bindings of
// the environment, Durable Objects with SQLite storage and an alarm over `bun:sqlite`, WebSocket
// hibernation over Bun's server sockets. Nothing is fetched: the Worker itself talks outside only
// through the optional Telegram bridge, when TG_* is in the environment.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Server, ServerWebSocket } from 'bun';
import { LocalState, type LocalSocket } from './state';
import { setUpgrade } from './workers-shim';

const SHIM = join(import.meta.dir, 'workers-shim.ts');

/** Maps `cloudflare:workers` to the shim for the imports that follow: call before importing the Worker. */
export function installShim(): void {
  Bun.plugin({
    name: 'city-local-cloudflare',
    setup(build) {
      build.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: SHIM }));
    },
  });
}

export interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx?: unknown): Promise<Response> };
  [name: string]: unknown;
}

export interface LocalOptions {
  worker: WorkerModule;
  /** Binding of the environment → export of the Worker (bindings.ts). */
  bindings: Record<string, string>;
  /** Plain variables of the environment: ORIGINS, STATS_KEY, TG_*... Undefined ones are left out. */
  vars?: Record<string, string | undefined>;
  /** Directory of the SQLite files, one per object; without it every object lives in memory. */
  storage?: string;
  /** Hears every alarm set (null: cancelled). The dev server sets timers; tests call `fireAlarms`. */
  alarm?: (id: string, at: number | null) => void;
}

interface Entry {
  state: LocalState;
  instance: object | null;
  /** Events run one after another, as in one isolate. */
  queue: Promise<unknown>;
}
type ObjectClass = new (ctx: LocalState, env: unknown) => object;
interface ObjectInstance {
  fetch?(request: Request): Promise<Response> | Response;
  webSocketMessage?(socket: LocalSocket, data: string | Uint8Array): Promise<void> | void;
  webSocketClose?(socket: LocalSocket, code: number): Promise<void> | void;
  webSocketError?(socket: LocalSocket): Promise<void> | void;
  alarm?(): Promise<void> | void;
}
/** What `server.upgrade` hands to the socket handlers. */
export type Pending = { objectId: string; request: Request };

export class LocalRuntime {
  readonly env: Record<string, unknown>;
  private readonly entries = new Map<string, Entry>();
  private readonly alarms = new Map<string, number>();
  private readonly background = new Set<Promise<unknown>>();
  /** The object a binding asked to upgrade, by the 101 response it returned. */
  private readonly upgrades = new WeakMap<Response, string>();

  constructor(private readonly options: LocalOptions) {
    if (options.storage) mkdirSync(options.storage, { recursive: true });
    const bindings = Object.fromEntries(
      Object.entries(options.bindings).map(([binding, name]) => [binding, this.namespace(name)]),
    );
    const vars = Object.fromEntries(
      Object.entries(options.vars ?? {}).filter(([, value]) => value !== undefined),
    );
    this.env = { ...bindings, ...vars };
  }

  private namespace(exportName: string) {
    return {
      idFromName: (name: string) => `${exportName}:${name}`,
      get: (id: string) => this.stub(id),
    };
  }

  /** What `env.BINDING.get(id)` is: the object's methods, `fetch` being the way to a WebSocket. */
  private stub(objectId: string): unknown {
    return new Proxy(
      {},
      {
        get: (_target, method) => {
          if (typeof method !== 'string' || method === 'then') return undefined;
          if (method === 'fetch')
            return (request: Request) => {
              void request;
              const response = new Response(null, { status: 101 });
              this.upgrades.set(response, objectId);
              return response;
            };
          return (...args: unknown[]) => this.call(objectId, method, args);
        },
      },
    );
  }

  private call(objectId: string, method: string, args: unknown[]): Promise<unknown> {
    return this.dispatch(objectId, instance => {
      const fn = (instance as Record<string, unknown>)[method];
      if (typeof fn !== 'function') throw new Error(`${objectId}: the object has no ${method}`);
      return (fn as (this: unknown, ...a: unknown[]) => unknown).apply(instance, args);
    });
  }

  /** One event of an object: after the ones before it and after whatever blocks concurrency. */
  private dispatch<T>(objectId: string, run: (instance: object) => Promise<T> | T): Promise<T> {
    const entry = this.entry(objectId);
    const task = entry.queue.then(async () => {
      const instance = this.instance(objectId, entry);
      await entry.state.gate;
      return run(instance);
    });
    entry.queue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  private entry(objectId: string): Entry {
    let entry = this.entries.get(objectId);
    if (!entry) {
      const file = this.options.storage
        ? join(this.options.storage, `${objectId.replace(/[^A-Za-z0-9_-]/g, '_')}.sqlite`)
        : ':memory:';
      entry = {
        state: new LocalState(file, at => this.alarm(objectId, at)),
        instance: null,
        queue: Promise.resolve(),
      };
      this.entries.set(objectId, entry);
    }
    return entry;
  }

  private instance(objectId: string, entry: Entry): object {
    if (!entry.instance) {
      const exportName = objectId.slice(0, objectId.indexOf(':'));
      const Class = this.options.worker[exportName] as ObjectClass | undefined;
      if (typeof Class !== 'function')
        throw new Error(`${objectId}: the Worker does not export ${exportName}`);
      entry.instance = new Class(entry.state, this.env);
    }
    return entry.instance;
  }

  private alarm(objectId: string, at: number | null): void {
    if (at === null) this.alarms.delete(objectId);
    else this.alarms.set(objectId, at);
    this.options.alarm?.(objectId, at);
  }

  /** Runs the alarms due at `now`; the dev server leaves it to its timers. */
  async fireAlarms(now = Date.now()): Promise<void> {
    for (const [objectId, at] of this.alarms)
      if (at <= now) {
        this.alarms.delete(objectId);
        await this.dispatch(objectId, instance => (instance as ObjectInstance).alarm?.());
      }
  }

  /** The object forgot its instance, as after a sleep: the next event makes a new one over the same state. */
  sleep(objectId: string): void {
    const entry = this.entries.get(objectId);
    if (entry) entry.instance = null;
  }

  /** What `ctx.waitUntil` kept: the Telegram posts of a chat message, for one. */
  async idle(): Promise<void> {
    while (this.background.size) {
      const all = [...this.background].map(p => p.catch(() => undefined));
      this.background.clear();
      await Promise.all(all);
    }
  }

  close(): void {
    for (const entry of this.entries.values()) entry.state.close();
    this.entries.clear();
  }

  /** The `fetch` of a Bun server. Undefined after a WebSocket upgrade, which is what Bun wants. */
  async fetch(request: Request, server?: Server<unknown>): Promise<Response | undefined> {
    // Cloudflare names the address of the caller; the Worker's limiters read it.
    const headers = Object.fromEntries(request.headers);
    const seen = request.headers.has('cf-connecting-ip')
      ? request
      : new Request(request, {
          headers: {
            ...headers,
            'cf-connecting-ip': server?.requestIP(request)?.address ?? '127.0.0.1',
          },
        });
    const response = await this.options.worker.default.fetch(seen, this.env, {
      waitUntil: (task: Promise<unknown>) => void this.background.add(task),
    });
    const objectId = this.upgrades.get(response);
    if (!objectId) return response;
    if (!server) return new Response('a WebSocket upgrade needs a Bun server', { status: 500 });
    return server.upgrade(request, { data: { objectId, request: seen } satisfies Pending })
      ? undefined
      : new Response('upgrade refused', { status: 500 });
  }

  private async objectSocket(
    ws: ServerWebSocket<Pending>,
  ): Promise<{ entry: Entry; socket: LocalSocket }> {
    const entry = this.entry(ws.data.objectId);
    return { entry, socket: entry.state.socket(ws as ServerWebSocket<unknown>) };
  }

  /** Handlers for `Bun.serve({ websocket })`. */
  readonly websocket = {
    open: async (ws: ServerWebSocket<Pending>): Promise<void> => {
      const { objectId, request } = ws.data;
      const { socket } = await this.objectSocket(ws);
      await this.dispatch(objectId, async instance => {
        // `new WebSocketPair()` inside the object's fetch happens before its first await.
        setUpgrade(socket);
        const handling = (instance as ObjectInstance).fetch?.(request);
        setUpgrade(null);
        const response = await handling;
        if (!response || response.status !== 101) ws.close(1008, 'refused by the object');
      });
    },
    message: async (
      ws: ServerWebSocket<Pending>,
      data: string | Buffer | ArrayBuffer,
    ): Promise<void> => {
      const { objectId } = ws.data;
      const { entry, socket } = await this.objectSocket(ws);
      // The auto-answer of the hibernation API: no event for the object.
      const auto = typeof data === 'string' ? entry.state.autoAnswer(data) : undefined;
      if (auto !== undefined) return socket.send(auto);
      // `binaryType` is `arraybuffer` (state.ts); a Buffer is read the same way.
      const bytes =
        typeof data === 'string'
          ? data
          : data instanceof ArrayBuffer
            ? new Uint8Array(data)
            : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      await this.dispatch(objectId, instance =>
        (instance as ObjectInstance).webSocketMessage?.(socket, bytes),
      );
    },
    close: async (ws: ServerWebSocket<Pending>, code: number): Promise<void> => {
      const { objectId } = ws.data;
      const { entry, socket } = await this.objectSocket(ws);
      entry.state.forget(ws as ServerWebSocket<unknown>);
      await this.dispatch(objectId, async instance => {
        if (code === 1006) await (instance as ObjectInstance).webSocketError?.(socket);
        else await (instance as ObjectInstance).webSocketClose?.(socket, code);
      });
    },
    error: (error: Error, ws: ServerWebSocket<Pending>): void => {
      console.error(`city-server: websocket of ${ws.data.objectId}: ${error.message}`);
    },
  };
}
