import { expect, test } from 'bun:test';
import {
  football,
  matchTime,
  highlights,
  minute,
  SECOND,
  END,
  type MatchInfo,
} from '../../src/game/football';
import { correctGoalRows } from '../../src/game/naftovyk';
import { goalOfRow } from '../../src/game/goal-shot';
import { indexPoses } from '../../src/app/football-motion';
const asset = (name: string) => Bun.file(new URL(`../../public/football/${name}`, import.meta.url));
const info: MatchInfo = await asset('match.json').json();
const track = football(await asset('match.bin').arrayBuffer(), {
  x: 0,
  y: 0,
  z: 0,
  ox: 0,
  oz: 1,
  width: 7.32,
});

test('the stadium clock respects extra time, the interval and the next kick-off', () => {
  expect(matchTime(0).frame).toBe(10);
  expect(minute(matchTime(3022900).frame)).toBe('50:22');
  expect(matchTime(3023000).breakLabel).toBe('Перерва');
  expect(matchTime(3923000).frame).toBe(SECOND);
  expect(minute(SECOND)).toBe('45:00');
  expect(matchTime(7199999).breakLabel).toBe('Матч завершено');
  expect(matchTime(7200000)).toEqual(matchTime(0));
});

test('both elevens match the roster at every substitution, with no duplicate players', () => {
  expect(info.players.length).toBe(36);
  for (const f of [10, SECOND, END - 1, ...info.players.flatMap(p => (p.start ? [p.start] : []))]) {
    track.seek(f);
    const rows = Array.from({ length: 22 }, (_, i) => track.player(i).row);
    expect(new Set(rows).size).toBe(22);
    for (const [i, row] of rows.entries()) {
      const p = info.players[row]!;
      expect(p.team).toBe(i < 11 ? 0 : 1);
      expect(p.start!).toBeLessThanOrEqual(f);
      expect(p.end!).toBeGreaterThanOrEqual(f);
    }
  }
});

test('the reconstructed scoring shot crosses inside the posts; overlapping chances form a single highlight', () => {
  const cuts = highlights(info.shots);
  expect(cuts.length).toBeLessThan(info.shots.length);
  const goal = cuts.find(c => c.goal)!;
  expect(info.players[goal.row]!.number).toBe(9);
  expect(track.seek(goal.frame).along).toBeGreaterThan(-96);
  const at = track.seek(goal.frame + 6);
  expect(at.along).toBeLessThan(-96);
  expect(Math.abs(at.across)).toBeLessThan(3.66);
  expect(at.up).toBeLessThan(2.44);
  expect(track.seek(19000).estimated).toBeTrue();
  expect(track.seek(SECOND).estimated).toBeFalse();
});

test('the corrected legacy south goal faces the opposite goal and rotates only once', () => {
  const rows = [[225.17, 1412.32, 225.87, 1413.86, 220.39, 1416.35, 219.69, 1414.81, 27.8, 30.24]];
  correctGoalRows(rows);
  const goal = goalOfRow(rows[0]!);
  correctGoalRows(rows);
  expect(goalOfRow(rows[0]!)).toEqual(goal);
  expect(goal.ox).toBeCloseTo(0.414, 2);
  expect(goal.oz).toBeCloseTo(-0.91, 2);
});

test('all five-minute pose pages decode, including the end of added time', async () => {
  for (let i = 0; i < 21; i++)
    expect(indexPoses(await asset(`body-${i}.bin`).arrayBuffer()).offsets.some(Boolean)).toBeTrue();
});
