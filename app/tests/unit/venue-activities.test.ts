import { expect, test } from 'bun:test';
import { EMPTY_CONFIG, type Screening } from '../../src/operations/config';
import { createBoxOffice, programme, TICKET_UAH } from '../../src/site/cinema/show';
import {
  HALL_DOORS,
  HALL_V,
  INSIDE,
  SEATS,
  standOf,
  toLocal,
  yawOf,
} from '../../src/site/cinema/plan';
import { createCinemaWalker } from '../../src/site/cinema/walker';
import {
  CANDLE_UAH,
  LIGHTING_RING,
  WICK_M,
  createCandles,
  type CandleHost,
} from '../../src/site/cathedral/candles';
import { createCathedralWalker } from '../../src/site/cathedral/walker';
import { HOLDERS, toWorld } from '../../src/site/cathedral/plan';
import { clearSettings } from '../../src/ui/dashboard/reset';
import { DEFAULT_PREFERENCES, loadPreferences, PREFERENCES_KEY } from '../../src/ui/preferences';

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    key: i => [...data.keys()][i] ?? null,
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: k => data.delete(k),
  };
}
const start = Date.UTC(2026, 11, 28, 10, 0);
const minute = (n: number) => new Date(start + n * 60000).toISOString();
const admin: Screening = {
  title: 'Тест',
  channel: 'Кнєжа',
  note: 'Пригоди',
  videoId: '0123456789A',
  from: minute(3),
  to: minute(12),
};

test('local cartoons alternate and fill only the gaps between admin screenings', () => {
  const later = { ...admin, from: minute(90), to: minute(120) };
  const config = { quests: {}, cinema: [admin, later] };
  const list = programme(config, start);
  expect(list[0]?.to).toBe(admin.from);
  expect(list[1]).toBe(admin);
  expect(list[2]?.from).toBe(admin.to);
  expect(list[2]?.videoId).not.toBe(list[3]?.videoId);
  expect(list.at(-1)).toBe(later);
  expect(programme(config, start + 13 * 60000)[0]).toEqual(list[2]);
});

test('future tickets persist, admit only during their slot and charge once', () => {
  const storage = memory();
  let paid = 0,
    now = start;
  const open = () =>
    createBoxOffice(
      { quests: {}, cinema: [admin] },
      storage,
      cost => {
        paid += cost;
        return true;
      },
      () => now,
    );
  const office = open();
  expect(office.buy(admin)).toBe('paid');
  expect(open().admitted()).toBe(false);
  now = Date.parse(admin.from);
  expect(open().admitted()).toBe(true);
  expect(open().buy(admin)).toBe('owned');
  now = Date.parse(admin.to);
  expect(office.admitted()).toBe(false);
  expect(office.buy(admin)).toBe('expired');
  expect(paid).toBe(TICKET_UAH);
  const empty = createBoxOffice(
    EMPTY_CONFIG,
    null,
    () => false,
    () => start,
  );
  expect(empty.buy(empty.current())).toBe('money');
  expect(empty.admitted()).toBe(false);
});

test('both entrances check tickets, a seated visitor returns to the foyer after the show', () => {
  const input = { seq: 1, forward: 1, strafe: 0, yaw: yawOf(0, 1), buttons: 0 };
  let valid = false,
    ended = 0;
  const walker = createCinemaWalker(
    0,
    undefined,
    () => valid,
    () => ended++,
  );
  const v = () => toLocal(walker.get().x, walker.get().z).v;
  for (const door of HALL_DOORS) {
    valid = false;
    walker.place((door.from + door.to) / 2, HALL_V - 0.1, input.yaw);
    for (let i = 0; i < 20; i++) walker.step(input, 0.03);
    expect(v()).toBeLessThanOrEqual(HALL_V);
    valid = true;
    for (let i = 0; i < 12; i++) walker.step(input, 0.03);
    expect(v()).toBeGreaterThan(HALL_V);
  }
  const spot = standOf(SEATS[0]!);
  walker.place(spot.u, spot.v, spot.yaw);
  expect(walker.toggleSeat()).toBe(true);
  valid = false;
  walker.step(input, 0.03);
  expect(ended).toBe(1);
  expect(walker.seated()).toBe(false);
  expect(v()).toBeCloseTo(INSIDE.v);
});

test('a candle is consumed at release, not when the shot starts; stopping restores camera and body', () => {
  const storage = memory();
  let balance = 0;
  let posed = false,
    view = false;
  const host: CandleHost = {
    storage,
    pay(cost) {
      if (balance < cost) return false;
      balance -= cost;
      return true;
    },
    pose: t => {
      posed = t !== null;
    },
    view: v => {
      view = !!v;
    },
    hand: out => {
      const p = toWorld(6, -2);
      return out.set(p.x, 1.26, p.z);
    },
    look: () => {},
    say: () => {},
  };
  const walker = createCathedralWalker(0);
  walker.place(-8.7, 6.94, 0);
  let candles = createCandles(host);
  candles.action(walker.get());
  expect(storage.length).toBe(0);
  balance = 2 * CANDLE_UAH;
  candles.action(walker.get());
  candles.action(walker.get());
  expect(balance).toBe(CANDLE_UAH);
  candles = createCandles(host);
  walker.place(5.5, -2.2, 0);
  candles.action(walker.get());
  candles.step(walker, 1);
  expect(candles.display(0, 0)?.lit).toBe(false);
  expect(view && posed).toBe(true);
  candles.finish();
  expect(view || posed).toBe(false);
  expect(storage.length).toBe(1);
  candles.action(walker.get());
  candles.step(walker, 2.4);
  const lit = candles.display(0, 0)!;
  expect(lit.lit).toBe(true);
  expect(
    LIGHTING_RING.some(
      s =>
        Math.hypot(
          lit.u + lit.axis.x * WICK_M - HOLDERS[0]!.u - s.u,
          lit.y + lit.axis.y * WICK_M - s.top - 0.028,
          lit.v + lit.axis.z * WICK_M - HOLDERS[0]!.v - s.v,
        ) < 0.001,
    ),
  ).toBe(true);
  candles.step(walker, 1.3);
  expect(storage.length).toBe(0);
  const placed = candles.display(0, 0)!;
  expect(Math.hypot(placed.u - HOLDERS[0]!.u, placed.v - HOLDERS[0]!.v)).toBeLessThan(0.28);
  candles.step(walker, 3);
  expect(view || posed).toBe(false);
  expect(candles.display(0, 0)).toEqual(placed);
  expect(candles.canAct(walker.get())).toBe(false);
});

test('reset only clears preferences, including device pairing and launch overrides', () => {
  const storage = memory();
  const url = new URL(
    'https://example.org/drive?camera=third&quality=high&drive=0&at=1,2,3#play=room',
  );
  const keep = [
    'bell.economy',
    'bell.calendar',
    'bell.nature.trees',
    'bell.cinema.tickets',
    'bell.cathedral.candle',
    'bell.suspension',
    'city.nick',
  ];
  const remove = [
    'bell.support-device',
    'bell-touch',
    'bell-audio-muted',
    'bell-appearance',
    'bell-layers',
    'bell-minimal',
    'bell.diag',
  ];
  for (const key of [...keep, ...remove]) storage.setItem(key, 'data');
  storage.setItem(
    PREFERENCES_KEY,
    JSON.stringify({ camera: 'third', stats: false, hunger: false }),
  );
  clearSettings(storage, url);
  expect(loadPreferences(storage)).toEqual({ ...DEFAULT_PREFERENCES, stats: false });
  expect(url.searchParams.get('camera')).toBeNull();
  expect(url.searchParams.get('quality')).toBeNull();
  expect(url.hash).toBe('#play=room');
  expect(url.searchParams.get('at')).toBe('1,2,3');
  for (const key of keep) expect(storage.getItem(key)).toBe('data');
  for (const key of remove) expect(storage.getItem(key)).toBeNull();
});
