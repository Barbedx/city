// Without a room server (`VITE_ROOM_SERVER=`: `bun run dev:offline`) no room is made or entered and
// nothing is called: the lobby only says there is no connection. Vite inlines the variable at build
// time; Bun (here) reads the environment when it is used, so each test sets it for itself.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { RoomLink, createRoom } from '../../src/net/room-link';

const had = {
  fetch: globalThis.fetch,
  server: process.env.VITE_ROOM_SERVER,
  stun: process.env.VITE_STUN_SERVER,
};
beforeEach(() => {
  process.env.VITE_ROOM_SERVER = '';
  process.env.VITE_STUN_SERVER = '';
});
afterEach(() => {
  for (const [key, value] of [
    ['VITE_ROOM_SERVER', had.server],
    ['VITE_STUN_SERVER', had.stun],
  ] as const)
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
});

const calls: string[] = [];
beforeEach(() => {
  globalThis.fetch = (async (input: Request | string | URL) => {
    calls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    return new Response('{}');
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = had.fetch;
  calls.length = 0;
});

const unavailable = 'Немає зв’язку з кімнатою. Спробуй ще раз.';

test('without a room server no room is made and nothing is fetched', async () => {
  await expect(createRoom({ time: 'day', weather: 'clear' })).rejects.toThrow(unavailable);
  expect(calls).toEqual([]);
});

test('without a room server a link is refused before a socket is opened', async () => {
  const link = new RoomLink({ nick: 'Їжак', slug: 'zelenyi-bober', key: 'k' });
  await expect(link.connect()).rejects.toThrow(unavailable);
  expect(calls).toEqual([]);
  link.close(false);
});
