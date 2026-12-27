import { expect, test } from 'bun:test';
import { focusDirections } from '../../src/ui/compass-focus';
import { heading } from '../../src/ui/player-status';

const origin = { x: 0, z: 0 };
const bike = { x: 6, z: 8, kind: 'bike' as const };
const food = { x: 800, z: 0, kind: 'food' as const };
const quest = { x: 140, z: 0, kind: 'quest' as const };
const station = { x: 0, z: 80, kind: 'station' as const };

test('the street bearing matches the game axes and wraps at north', () => {
  expect(heading(0)).toBe('Пн');
  expect(heading(-Math.PI / 2)).toBe('Сх');
  expect(heading(Math.PI / 2)).toBe('Зх');
  expect(heading(Math.PI)).toBe('Пд');
  expect(heading(2 * Math.PI - 0.1)).toBe('Пн');
  expect(heading(4 * Math.PI + Math.PI / 4)).toBe('Пн-Зх');
});

test('one useful nearby marker, with longer range at the wheel', () => {
  const places = [station, food];
  expect(focusDirections(places, origin, false, false)).toEqual([station]);
  expect(focusDirections(places, origin, true, false)).toEqual([]);
  expect(focusDirections([...places, bike], origin, true, false)).toEqual([bike]);
});

test('directions prioritise an urgent meal and the last part of the task', () => {
  const places = [station, quest, bike, food];
  expect(focusDirections(places, origin, true, true)).toEqual([food]);
  expect(focusDirections(places, origin, true, false)).toEqual([quest]);
  expect(focusDirections([food, { ...quest, x: 1200 }], origin, false, false)).toEqual([]);
});

test('at most two directions to nearby towns on the open road', () => {
  const towns = [550, 840, 890].map(x => ({ x, z: 0, kind: 'settlement' as const }));
  expect(focusDirections(towns, origin, false, false)).toEqual(towns.slice(0, 2));
});
