/**
 * Where the anonymous statistics go. Empty: nothing is collected, kept or sent, and the option for it
 * is not shown. The full address ends with `/api/stats` (server/). `VITE_STATS_URL` names another
 * server: the local one of `bun run dev:server`, or empty for a page that speaks to nobody.
 */
export const STATS_URL: string =
  import.meta.env.VITE_STATS_URL ?? 'https://city-server.vov-che.workers.dev/api/stats';
