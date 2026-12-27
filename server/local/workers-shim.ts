// The parts of `cloudflare:workers` that the Worker uses, inside the emulated runtime of runtime.ts:
// a Bun plugin maps the specifier to this file, so the Worker's own classes run unchanged. The types
// of the real runtime are in ../src/cloudflare.d.ts; keep the two alike.
import type { LocalSocket, LocalState } from './state';

let upgrading: LocalSocket | null = null;
/** runtime.ts names the socket of the upgrade whose `fetch` the object is handling now. */
export const setUpgrade = (socket: LocalSocket | null): void => {
  upgrading = socket;
};

export abstract class DurableObject<Env = unknown> {
  protected readonly ctx: LocalState;
  protected readonly env: Env;
  constructor(ctx: LocalState, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }
}

export class WebSocketRequestResponsePair {
  constructor(
    readonly request: string,
    readonly response: string,
  ) {}
}

/** `[1]` is the server's end of the upgraded Bun socket; `[0]` only fills the 101 response. */
export class WebSocketPair {
  0: LocalSocket;
  1: LocalSocket;
  constructor() {
    if (!upgrading)
      throw new Error('WebSocketPair: no upgrade in progress (runtime.ts sets it before fetch)');
    this[0] = upgrading;
    this[1] = upgrading;
  }
}

// The Worker uses these two as globals, as on Cloudflare.
Object.assign(globalThis, { WebSocketPair, WebSocketRequestResponsePair });
