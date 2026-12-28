import { DurableObject, type DurableState } from 'cloudflare:workers';

export interface Revision<T = unknown> {
  revision: number;
  value: T;
}
export interface AdminStorage {
  read(key: string): Promise<Revision | null>;
  write(key: string, revision: number, value: unknown): Promise<Revision | null>;
}

export class Admin extends DurableObject {
  constructor(ctx: DurableState, env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, value TEXT NOT NULL) WITHOUT ROWID',
    );
  }

  read(key: string): Revision | null {
    const row = this.ctx.storage.sql
      .exec('SELECT revision, value FROM settings WHERE id = ?', key)
      .toArray()[0];
    return row ? { revision: Number(row.revision), value: JSON.parse(String(row.value)) } : null;
  }

  write(key: string, revision: number, value: unknown): Revision | null {
    return this.ctx.storage.transactionSync(() => {
      if ((this.read(key)?.revision ?? 0) !== revision) return null;
      const next = revision + 1;
      this.ctx.storage.sql.exec(
        'INSERT INTO settings VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET revision = excluded.revision, value = excluded.value',
        key,
        next,
        JSON.stringify(value),
      );
      return { revision: next, value };
    });
  }
}
