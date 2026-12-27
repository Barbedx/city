import { expect, test } from 'bun:test';
import { createDispatch } from '../../src/bus/dispatch';
import { busLines } from '../../src/bus/network';
import { rectangleGap } from '../../src/drive/impact-geometry';

// Paired approaches on the actual loops. Vary only the arrival time and
// approach speed, keeping the real path, both overhangs and the dispatch clock.
for (const [id, title, a, b, va, vb] of [
  ['r1', 'two branches merging in the centre', 5527, 969, 4.7, 3],
  ['r1', 'buses clearing opposite bends', 6190, 452, 6, 2.4],
  ['r101', 'the coach already turning across the opposing lane', 420, 39795, 5, 4],
  ['r103', 'coaches converging at the bend outside Буймерівка', 6870, 7610, 5.6, 4.1],
] as const)
  test(title, () => {
    const plan = busLines().find(p => p.route.id === id)!;
    const eye = plan.path.at(a);
    const state = plan.state(0, 0);
    for (const hz of [12, 24, 50]) {
      const dispatch = createDispatch([
        {
          ...plan,
          buses: 2,
          state(i, t) {
            const speed = i ? vb : va;
            return { ...state, s: (i ? b : a) + t * speed, speed, doors: 0, stop: null };
          },
        },
      ]);
      let clearance = Infinity;
      for (let k = 0; k <= hz * 30; k++) {
        const near = dispatch.update(k / hz, eye, [], null, null);
        const x = near[0]!,
          y = near[1]!;
        clearance = Math.min(clearance, rectangleGap(x.x - y.x, x.z - y.z, y.yaw, y, x.yaw, x));
      }
      expect(clearance).toBeGreaterThan(0.25);
      expect(dispatch.fleet[0]!.s - a).toBeGreaterThan(55);
      expect(dispatch.fleet[1]!.s - b).toBeGreaterThan(55);
    }
  });

test('both 11.2 m coaches fit in the 13 m station bays and serve their own doors', () => {
  const plans = busLines().filter(p => p.route.id === 'r101' || p.route.id === 'r102');
  const dispatch = createDispatch(
    plans.map(plan => {
      const waiting = plan.state(0, 0);
      return {
        ...plan,
        buses: 1,
        state(_i, t) {
          if (plan.route.id === 'r102' || t >= 3) return waiting;
          return { ...waiting, s: waiting.s - (3 - t), doors: 0, stop: null, speed: 1 };
        },
      };
    }),
  );
  const aim = plans[0]!.path.at(13);
  let clearance = Infinity;
  for (let k = 0; k <= 300; k++) {
    const near = dispatch.update(k / 30, aim, [], null, null);
    const a = near[0]!,
      b = near[1]!;
    clearance = Math.min(clearance, rectangleGap(a.x - b.x, a.z - b.z, b.yaw, b, a.yaw, a));
  }
  expect(clearance).toBeGreaterThan(1.4);
  expect(dispatch.fleet.map(bus => bus.state.stop)).toEqual([0, 0]);
  expect(dispatch.fleet.map(bus => bus.s)).toEqual([13, 26]);
});
