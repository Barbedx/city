// The storage, the sockets and the gate of one Durable Object, as `cloudflare.d.ts` describes them,
// on `bun:sqlite`. Kept apart from the class instance so an object can be "woken" again with a new
// instance and the same state, as after a sleep on Cloudflare. Not reproduced: limits, isolation,
// the exact order of events between objects (server/README.md → "What the emulation is not").
import type { ServerWebSocket } from 'bun';
import { Database } from 'bun:sqlite';

const OPEN = 1;
const KV = '_kv';

/** The server's end of one WebSocket, what the Worker's objects see. */
export class LocalSocket {
  private attachment: unknown = null;
  constructor(readonly inner: ServerWebSocket<unknown>) {
    inner.binaryType = 'arraybuffer';
  }
  get readyState(): number {
    return this.inner.readyState;
  }
  send(data: string | Uint8Array): void {
    if (this.readyState !== OPEN) return;
    this.inner.send(data as string);
  }
  close(code: number, reason: string): void {
    if (this.readyState !== OPEN) return;
    this.inner.close(code, reason);
  }
  serializeAttachment(value: unknown): void {
    this.attachment = structuredClone(value);
  }
  deserializeAttachment(): unknown {
    return this.attachment;
  }
}

type Row = Record<string, string | number | null>;

/** `storage.sql`, the key-value part and the one alarm. */
export class LocalStorage {
  private readonly db: Database;
  alarmAt: number | null = null;

  /** `file`: a path to keep the object between runs, or `:memory:`. */
  constructor(
    file: string,
    private readonly alarm: (at: number | null) => void,
  ) {
    this.db = new Database(file, { create: true, strict: true });
    this.db.exec(`CREATE TABLE IF NOT EXISTS ${KV} (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  }
  close(): void {
    this.db.close();
  }
  readonly sql = {
    exec: (query: string, ...bindings: (string | number)[]) => {
      const rows = this.db.prepare(query).all(...bindings) as Row[];
      return { toArray: (): Row[] => rows.slice() };
    },
  };
  transactionSync<T>(run: () => T): T {
    return this.db.transaction(run)();
  }
  async get<T>(key: string): Promise<T | undefined> {
    const row = this.db.prepare(`SELECT value FROM ${KV} WHERE key = ?`).get(key) as Row | null;
    return row ? (JSON.parse(String(row.value)) as T) : undefined;
  }
  async put(key: string, value: unknown): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO ${KV} VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(key, JSON.stringify(value));
  }
  /** Everything goes: the SQL tables, the keys and the alarm. */
  async deleteAll(): Promise<void> {
    const tables = (
      this.db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> ?",
        )
        .all(KV) as Row[]
    ).map(row => String(row.name));
    this.transactionSync(() => {
      for (const name of tables) this.db.exec(`DELETE FROM "${name}"`);
      this.db.exec(`DELETE FROM ${KV}`);
    });
    await this.setAlarm(null);
  }
  getAlarm(): Promise<number | null> {
    return Promise.resolve(this.alarmAt);
  }
  async setAlarm(at: number | null): Promise<void> {
    this.alarmAt = at;
    this.alarm(at);
  }
}

/** `this.ctx` of an object: the storage, the hibernated sockets, the auto-answer and the gate. */
export class LocalState {
  readonly storage: LocalStorage;
  /** Accepted sockets that are still open, by the Bun socket they wrap: they outlive the instance. */
  private readonly sockets = new Map<ServerWebSocket<unknown>, LocalSocket>();
  private autoResponse: { request: string; response: string } | null = null;
  /** What `blockConcurrencyWhile` holds; events wait for it. */
  gate: Promise<unknown> = Promise.resolve();

  constructor(file: string, alarm: (at: number | null) => void) {
    this.storage = new LocalStorage(file, alarm);
  }
  close(): void {
    this.storage.close();
  }
  /** The one adapter of a Bun socket, made on first sight so attachments survive a new instance. */
  socket(inner: ServerWebSocket<unknown>): LocalSocket {
    let socket = this.sockets.get(inner);
    if (!socket) this.sockets.set(inner, (socket = new LocalSocket(inner)));
    return socket;
  }
  forget(inner: ServerWebSocket<unknown>): void {
    this.sockets.delete(inner);
  }
  acceptWebSocket(socket: LocalSocket): void {
    this.sockets.set(socket.inner, socket);
  }
  getWebSockets(): LocalSocket[] {
    return [...this.sockets.values()].filter(socket => socket.readyState === OPEN);
  }
  setWebSocketAutoResponse(pair: { request: string; response: string }): void {
    this.autoResponse = pair;
  }
  /** The answer of the auto-response, or undefined when the message goes to the object. */
  autoAnswer(text: string): string | undefined {
    return this.autoResponse?.request === text ? this.autoResponse.response : undefined;
  }
  blockConcurrencyWhile<T>(run: () => Promise<T>): Promise<T> {
    const task = run();
    this.gate = Promise.all([this.gate, task.catch(() => undefined)]).then(() => undefined);
    return task;
  }
}
