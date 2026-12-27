import { breakAt } from '../../app/src/net/room-breaks';
import type { Connection, Saved } from './room';
import { createLimiter } from './limiter';

const REPAIR_MS = 40_000;
const KEEP_CLEAR_M = 60;
const MAX_BREAKS = 192;

/** A collision change outlives its reporter, and is replayed on hello. Check for repairs
 * on position reports instead of waking a room to run a simulation or one timer per prop. */
export function roomBreaks(saved: Saved, present: () => Connection[], save: () => void) {
  const hits = createLimiter<Connection>(32, 2000);
  const records = new Map(saved.breaks);
  let checkAt = 0;
  function persist() {
    saved.breaks = [...records];
    save();
  }
  function notify(key: string, broken: boolean, to = present()) {
    const data = JSON.stringify({ t: 'break', key, broken });
    for (const c of to) c.send(data);
  }
  return {
    keys: () => [...records.keys()],
    hit(c: Connection, key: string, now: number) {
      const point = breakAt(key),
        { player, seen } = c.link;
      if (records.has(key)) return notify(key, true, [c]);
      if (
        !point ||
        !seen ||
        !player ||
        player.away ||
        now - seen.at > 2500 ||
        Math.hypot(point.x - seen.x, point.z - seen.z) > 80 ||
        records.size >= MAX_BREAKS ||
        !hits.allow(c, now)
      )
        return notify(key, false, [c]);
      records.set(key, now + REPAIR_MS);
      persist();
      notify(key, true);
    },
    check(now: number) {
      if (!records.size || now < checkAt) return;
      checkAt = now + 2000;
      const nearby = present()
        .map(c => c.link.seen)
        .filter(s => s !== null && now - s.at <= 3000);
      const repaired = [];
      for (const [key, due] of records) {
        if (now < due) continue;
        const point = breakAt(key);
        if (point && nearby.some(s => s && Math.hypot(point.x - s.x, point.z - s.z) < KEEP_CLEAR_M))
          continue;
        records.delete(key);
        repaired.push(key);
      }
      if (repaired.length) persist();
      for (const key of repaired) notify(key, false);
    },
  };
}
