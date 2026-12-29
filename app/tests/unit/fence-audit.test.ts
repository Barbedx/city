import { describe, expect, test } from 'bun:test';
import { auditFences, type FenceReport, type P, type Panel } from '../../tools/fence-audit';

const panel = (a: P, b: P, top = 1.5, look = 'mesh'): Panel => ({
  a,
  b,
  topA: top,
  topB: top,
  look,
});
const pillar = (x: number, z: number): Panel => panel([x - 0.15, z], [x + 0.15, z], 2, 'post');
const boxOf = ({ a, b }: Panel) => {
  const hu = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
  const [ux, uz] = [(b[0] - a[0]) / 2 / hu, (b[1] - a[1]) / 2 / hu];
  return { cx: (a[0] + b[0]) / 2, cz: (a[1] + b[1]) / 2, ux, uz, vx: -uz, vz: ux, hu, hv: 0.06 };
};
const count = (panels: Panel[], more: Partial<Parameters<typeof auditFences>[0]> = {}) => {
  const report: FenceReport = auditFences({ panels, roads: [], houses: [], ...more });
  return Object.fromEntries(
    Object.entries(report).flatMap(([k, v]) => (v.length ? [[k, v.length]] : [])),
  );
};

describe('fence audit', () => {
  test('a straight run with a corner is fine', () => {
    const run = [panel([0, 0], [5, 0]), panel([5, 0], [10, 0]), panel([10, 0], [10, 5])];
    expect(count(run, { boxes: run.map(boxOf) })).toEqual({});
  });

  test('a missing panel is a gap, unless gate pillars stand on both sides', () => {
    const run = [panel([0, 0], [5, 0]), panel([7, 0], [12, 0])];
    expect(count(run)).toEqual({ gap: 1 });
    expect(count([...run, pillar(5, 0), pillar(7, 0)])).toEqual({});
  });

  test('panels turned across the line of the fence, as the sports grounds had them', () => {
    const turned = [0, 1, 2].map(i => {
      const [x, z] = [i * 2.5 * Math.cos(0.3), i * 2.5 * Math.sin(0.3)];
      return panel([x - 1.25, z], [x + 1.25, z]);
    });
    expect(count(turned)).toEqual({ askew: 2 });
  });

  test('a jump of the top edge, but not at a gate', () => {
    expect(count([panel([0, 0], [5, 0]), panel([5, 0], [10, 0], 1.8)])).toEqual({ step: 1 });
    expect(count([panel([0, 0], [5, 0]), panel([5, 0], [6.4, 0], 1.8)])).toEqual({});
  });

  test('a fence over a gate counts for both', () => {
    expect(count([panel([0, 0], [8, 0]), panel([3, 0], [4.4, 0], 1.8, 'gate')])).toEqual({
      doubled: 2,
    });
  });

  test('fences on a road and through a house', () => {
    const roads = [{ a: [5, -9] as P, b: [5, 9] as P, half: 3 }];
    const houses: P[][] = [[[1, -3], [9, -3], [9, 3], [1, 3]]]; // prettier-ignore
    expect(count([panel([0, 0], [8, 0])], { roads })).toEqual({ road: 1 });
    expect(count([panel([0, 0], [8, 0])], { houses })).toEqual({ house: 1 });
  });

  test('a house that stands in the line closes the run', () => {
    const run = [panel([0, 0], [5, 0]), panel([7, 0], [12, 0])];
    const corner: P[] = [[5, 0.1], [7, 0.1], [7, 6], [5, 6]]; // prettier-ignore
    expect(count(run, { houses: [corner] })).toEqual({});
    expect(count(run, { houses: [corner.map(([x, z]): P => [x, z + 1])] })).toEqual({ gap: 1 });
    // A way in between two wings of one house stays a gap.
    const wings: P[] = [[4, 0], [5.1, 0], [5.1, 5], [6.9, 5], [6.9, 0], [8, 0], [8, 9], [4, 9]]; // prettier-ignore
    expect(count(run, { houses: [wings] })).toMatchObject({ gap: 1 });
    // A narrow one in a long gap too, wherever it is.
    const long = [panel([0, 0], [5, 0]), panel([8.4, 0], [14, 0])];
    for (const x of [5.4, 5.7, 6, 6.35, 6.7, 7, 7.3]) {
      const narrow: P[] = [[4, 0], [x, 0], [x, 5], [x + 0.72, 5], [x + 0.72, 0], [9, 0], [9, 9], [4, 9]]; // prettier-ignore
      expect(count(long, { houses: [narrow] })).toMatchObject({ gap: 1 });
    }
  });

  test('a drawn panel without its collision box', () => {
    const one = panel([0, 0], [5, 0]);
    expect(count([one], { boxes: [] })).toEqual({ walkThrough: 1 });
  });
});
