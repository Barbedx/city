/** Each decision has an address, not a position in one shared mutable random stream. */
export function roomWord(seed: number, domain: number, index = 0): number {
  let n = seed ^ Math.imul(domain, 0x9e3779b9) ^ Math.imul(index, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export interface RoomTime {
  seed: number;
  elapsed(): number;
}

export function roomTime(link: {
  room: { since: number; seed: number };
  roomNow(): number;
}): RoomTime {
  return {
    seed: link.room.seed,
    elapsed: () => Math.max(0, (link.roomNow() - link.room.since) / 1000),
  };
}
