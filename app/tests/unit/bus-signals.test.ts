import { expect, test } from 'bun:test';
import { busLines } from '../../src/bus/network';
import { mayAlight } from '../../src/bus/ride';
import { signalColor, SIGNAL_CYCLE_S } from '../../src/traffic/signal-phase';

const DT_S = 0.1;
const lines = busLines().filter(line => line.route.signals.length);

test('every scheduled bus clears the line on green on consecutive laps', () => {
  const wrong: string[] = [];
  let checked = 0;
  for (const line of lines) {
    for (let bus = 0; bus < line.buses; bus++) {
      const start = 1_755_600_007;
      let last = line.state(bus, start).s;
      let passed = 0;
      for (let i = 1; i <= Math.ceil((2 * line.cycle) / DT_S); i++) {
        const t = start + i * DT_S;
        const now = line.state(bus, t);
        for (const signal of line.route.signals) {
          if (last >= signal.s || now.s < signal.s) continue;
          passed++;
          const colour = signalColor(t, signal.offsetS, signal.axis);
          if (colour !== 'green') wrong.push([line.route.number, bus, signal.s, colour].join('/'));
        }
        last = now.s;
      }
      checked += passed;
      expect(passed).toBe(line.route.signals.length * 2);
    }
  }
  expect(checked).toBeGreaterThan(0);
  expect(wrong).toEqual([]);
});

test('a red light is a smooth stop with closed doors and a real arrival prediction', () => {
  let stopped = 0;
  for (const line of lines) {
    expect(line.cycle % SIGNAL_CYCLE_S).toBe(0);
    for (const signal of line.route.signals) {
      let last = line.state(0, 0);
      let waiting = 0;
      for (let i = 1; i <= line.cycle / DT_S; i++) {
        const t = i * DT_S;
        const now = line.state(0, t);
        if (Math.abs(now.s - signal.s) < 70) {
          const accel = (now.speed - last.speed) / DT_S;
          expect(accel).toBeGreaterThanOrEqual(-1.201);
          expect(accel).toBeLessThanOrEqual(1.001);
          if (now.speed === 0) {
            expect(signal.s - now.s).toBeGreaterThan(1);
            expect(signal.s - now.s).toBeLessThan(3);
            expect(mayAlight(now)).toBe(false);
            expect(now.stop).toBeNull();
            expect(now.doors).toBe(0);
            expect(line.state(0, t + now.left + 0.1).stop).toBe(now.next);
            waiting += DT_S;
          }
        }
        last = now;
      }
      if (waiting) stopped++;
      expect(waiting).toBeLessThan(SIGNAL_CYCLE_S);
    }
  }
  expect(stopped).toBeGreaterThan(0);
});
