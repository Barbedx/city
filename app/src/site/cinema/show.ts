import type { GameConfig, Screening } from '../../operations/config';

export const TICKET_UAH = 25;
const SLOT_MS = 5 * 60_000;
const LOCAL = [
  { videoId: 'local:sky', title: 'Лист до місяця', note: 'Пригоди паперового літачка' },
  { videoId: 'local:river', title: 'Вогник на Ворсклі', note: 'Як каченя знайшло родину' },
];
export const ticketId = (show: Screening) => `${show.from}/${show.to}/${show.videoId}`;

/** Fill only the gaps between administrator screenings. Stable boundaries even on a late visit. */
export function programme({ cinema }: GameConfig, now: number): Screening[] {
  const list: Screening[] = [];
  let cursor = now;
  while (list.length < 6) {
    const next = cinema.find(s => Date.parse(s.to) > cursor);
    if (next && Date.parse(next.from) <= cursor) {
      list.push(next);
      cursor = Date.parse(next.to);
      continue;
    }
    const slot = Math.floor(cursor / SLOT_MS);
    const previous = cinema.findLast(s => Date.parse(s.to) <= cursor);
    const from = Math.max(slot * SLOT_MS, previous ? Date.parse(previous.to) : -Infinity);
    cursor = Math.min((slot + 1) * SLOT_MS, next ? Date.parse(next.from) : Infinity);
    list.push({
      ...LOCAL[((slot % LOCAL.length) + LOCAL.length) % LOCAL.length]!,
      channel: 'Кнєжа',
      from: new Date(from).toISOString(),
      to: new Date(cursor).toISOString(),
    });
  }
  // An administrator's evening show is bookable even early in the morning.
  const last = list.at(-1)!.to;
  return list.concat(cinema.filter(s => s.from >= last));
}

export function createBoxOffice(
  config: GameConfig,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  pay: (price: number) => boolean,
  clock = Date.now,
) {
  const key = 'bell.cinema.tickets';
  const tickets = new Set<string>();
  try {
    const saved: unknown = JSON.parse(storage?.getItem(key) ?? '[]');
    if (Array.isArray(saved)) for (const id of saved) if (typeof id === 'string') tickets.add(id);
  } catch {
    /* Unavailable storage: keep the tickets for this session. */
  }
  let list: Screening[] = [];
  let until = 0;
  let since = 0;
  const shows = () => {
    const now = clock();
    if (!list.length || now >= until || now < since) {
      list = programme(config, now);
      since = Date.parse(list[0]!.from);
      until = Date.parse(list[0]!.to);
      for (const id of tickets) if (!list.some(s => ticketId(s) === id)) tickets.delete(id);
    }
    return list;
  };
  const current = () => shows()[0]!;
  const has = (s: Screening) => tickets.has(ticketId(s));
  return {
    shows,
    current,
    has,
    admitted: () => has(current()),
    buy(s: Screening) {
      if (!shows().some(item => ticketId(item) === ticketId(s))) return 'expired';
      if (has(s)) return 'owned';
      if (!pay(TICKET_UAH)) return 'money';
      tickets.add(ticketId(s));
      try {
        storage?.setItem(key, JSON.stringify([...tickets]));
      } catch {
        /* Still valid in memory. */
      }
      return 'paid';
    },
  } as const;
}
export type BoxOffice = ReturnType<typeof createBoxOffice>;
