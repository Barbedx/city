import { expect, test } from 'bun:test';
import { busLines, NETWORK } from '../../src/bus/network';
import { SHAPES } from '../../src/bus/seats';
import { mayAlight } from '../../src/bus/ride';

const DT_S = 0.1;

test('a bus enters and leaves each stop without spinning round on the pavement', () => {
  let bends = 0;
  for (const { path, route } of busLines()) {
    for (const entry of route.stops) {
      const turn = path.pose(entry.s + 4).yaw - path.pose(entry.s - 4).yaw;
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(Math.PI / 2);
      bends++;
    }
  }
  expect(bends).toBeGreaterThan(0);
});

test('the rural coach backs through the junction with closed doors, pauses and drives away', () => {
  const line = busLines().find(candidate => candidate.route.reverse)!;
  const { from, to } = line.route.reverse!;
  const stop = NETWORK.stops.find(s => s.id === 'buimer')!;
  const at = line.path.pose(from);
  const shape = SHAPES[line.route.kind];
  const doorX = at.x + (shape.width / 2) * Math.cos(at.yaw) + shape.doors[0]! * Math.sin(at.yaw);
  const doorZ = at.z - (shape.width / 2) * Math.sin(at.yaw) + shape.doors[0]! * Math.cos(at.yaw);
  expect(Math.hypot(doorX - stop.x, doorZ - stop.z)).toBeLessThan(3.2);
  let previous = line.state(0, 0);
  let backed = 0,
    standing = 0;
  let left = false;
  for (let i = 1; i < line.cycle / DT_S; i++) {
    const now = line.state(0, i * DT_S);
    if (now.s >= from && now.s <= to + 2) {
      const p = line.path.pose(now.s);
      const before = line.path.pose(previous.s);
      const turn = p.yaw - before.yaw;
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(0.2);
      if (now.stop === null && now.s < to - 0.001) {
        expect(now.speed).toBeLessThanOrEqual(2.21);
        expect(mayAlight(now)).toBe(false);
        expect(now.doors).toBe(0);
        const heading = -(p.x - before.x) * Math.sin(p.yaw) - (p.z - before.z) * Math.cos(p.yaw);
        expect(heading).toBeLessThanOrEqual(0.001);
        const wheel = line.path.travel(previous.s) - line.path.travel(now.s);
        expect(wheel).toBeGreaterThanOrEqual(0);
        backed += wheel;
      }
      if (Math.abs(now.s - to) < 0.001 && now.speed === 0) standing += DT_S;
      if (now.s > to + 1 && line.path.travel(now.s) > line.path.travel(previous.s)) left = true;
    }
    previous = now;
  }
  expect(backed).toBeCloseTo(to - from, 1);
  expect(standing).toBeGreaterThanOrEqual(1);
  expect(left).toBe(true);
});
