import { expect, test } from 'bun:test';
import { createShotsRecord } from '../../src/game/shots-record';

test('the record only grows and survives a broken storage', () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
  const record = createShotsRecord(storage);
  expect(record.best()).toBeNull();
  expect(record.keep(7)).toBe(true);
  expect(record.keep(7)).toBe(false);
  expect(record.keep(3)).toBe(false);
  expect(createShotsRecord(storage).best()).toBe(7);
  kept.set('bell.stadium-kicks', '99');
  expect(record.best()).toBeNull();
  const full = {
    getItem: () => null,
    setItem: () => {
      throw new Error('full');
    },
  };
  expect(createShotsRecord(full).keep(5)).toBe(true);
});
