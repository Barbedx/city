// How the environment of the Worker names its Durable Objects: one table for the bundle (build.ts) and
// for the local runtime (dev.ts). The type `Env` in src/index.ts says the same by hand.
/** Binding of the environment → export of the Worker; every export is a Durable Object with SQLite. */
export const BINDINGS = {
  STATS: 'Stats',
  ROOMS: 'Room',
  CHAT: 'GlobalChat',
  ADMIN: 'Admin',
} as const;
