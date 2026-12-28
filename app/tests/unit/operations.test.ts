import { expect, test } from 'bun:test';
import { today } from '../../src/calendar/calendar';
import { readGameConfig, screeningAt } from '../../src/operations/config';

test('scheduled quests keep the play date as their progress key and honour a started quest', () => {
  const date = new Date(2027, 1, 15);
  const key = '2027-02-15';
  expect(today(date, null, { [key]: '12-27' })).toMatchObject({ day: { day: '12-27' }, key });
  expect(today(date, null, { [key]: null })).toBeNull();
  expect(today(date, null, { [key]: null }, { [key]: '12-27' })).toMatchObject({
    day: { day: '12-27' },
    key,
  });
  expect(today(date, '12-27', { [key]: null })).toMatchObject({ day: { day: '12-27' } });
});

test('the cinema programme uses the given instant with an exclusive end', () => {
  const from = '2027-01-01T12:00:00.000Z';
  const to = '2027-01-01T13:00:00.000Z';
  const screening = {
    from,
    to,
    videoId: 'aBcDeFg-hiJ',
    title: 'Фільм',
    note: 'Прем’єра',
    channel: 'Канал',
  };
  const config = readGameConfig({ quests: {}, cinema: [screening] })!;
  expect(screeningAt(config, new Date(from))).toEqual(screening);
  expect(screeningAt(config, new Date(to))).toBeUndefined();
});
