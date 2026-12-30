import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import {
  findChimneys,
  pickPlumes,
  PLUME_FLOATS,
  SMOKING,
  smokingChimneys,
  type Chimney,
} from '../../src/render/city/smoke/chimneys';
import { createSmokeLayer, SMOKE } from '../../src/render/city/smoke/smoke-layer';
import { createFeatureList } from '../../src/render/pace/features';
import { PAGE_REACH } from '../../src/app/page-policy';
import { FRAME_FLOATS } from '../../src/render/light/frame-block';
import { seasonNow } from '../../src/season/state';
import { fakeGl } from './city-fake-gl';
import { fakePass } from './city-pass-fixture';

type Wall = readonly [x0: number, z0: number, x1: number, z1: number];
/** Upright walls of one material from the roof to `top`. */
function walls(top: number, lines: readonly Wall[], material = 'chimney_brick') {
  const positions = lines.flatMap(([x0, z0, x1, z1]) => [
    ...[x0, top - 1.5, z0, x1, top - 1.5, z1],
    ...[x1, top, z1, x0, top, z0],
  ]);
  const indices = lines.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k));
  return { material, positions: new Float32Array(positions), indices };
}
/** Two crossed walls, as the generator draws a chimney in the town, turned by `turn`. */
const crossed = (x: number, z: number, top: number, half = 0.4, turn = 0.3) => {
  const [c, s] = [Math.cos(turn) * half, Math.sin(turn) * half];
  return walls(top, [
    [x - c, z - s, x + c, z + s],
    [x + s, z - c, x - s, z + c],
  ]);
};
const box = (x: number, z: number, top: number, w: number, d: number) =>
  walls(top, [
    [x - w, z - d, x + w, z - d],
    [x + w, z - d, x + w, z + d],
    [x + w, z + d, x - w, z + d],
    [x - w, z + d, x - w, z - d],
  ]);

test('smoke leaves the mouth of the chimney of a town house and of a village house', () => {
  const mouths = findChimneys([crossed(10, 20, 6.5), box(40, 20, 5.25, 0.24, 0.24)]);
  expect([...mouths].map(v => Math.round(v * 100) / 100)).toEqual([10, 6.5, 20, 40, 5.25, 20]);
});

test('vents and parapets of blocks, lone walls and other bricks are no chimneys', () => {
  const parts = [
    box(0, 0, 20, 0.42, 0.27),
    box(5, 0, 20, 0.38, 0.28),
    walls(16, [[0, 0, 30, 0]]),
    walls(9, [[60, 0, 60.7, 0]]),
    { ...crossed(80, 0, 9), material: 'brick_red' },
  ];
  expect(findChimneys(parts).length).toBe(0);
});

const town = (): Float32Array => {
  const mouths: number[] = [];
  for (let i = 0; i < 4000; i++) mouths.push((i % 80) * 22 + 0.3, 6, Math.floor(i / 80) * 31 + 0.7);
  return new Float32Array(mouths);
};

test('about every fourth house has a fire by day, more in the evening, always the same ones', () => {
  const smoking = smokingChimneys(town());
  expect(smoking.length / 4000).toBeCloseTo(SMOKING.evening, 1);
  const day = smoking.filter(({ seed }) => seed < SMOKING.day);
  expect(day.length / 4000).toBeGreaterThan(0.21);
  expect(day.length / 4000).toBeLessThan(0.29);
  expect(smokingChimneys(town())).toEqual(smoking);
});

const strengths = (sites: Chimney[], x: number, most: number, evening = 1, reach = 280) => {
  const out = new Float32Array((Math.ceil(most) + 1) * PLUME_FLOATS);
  const count = pickPlumes(sites, [x, 1.7, 700], { most, reach, evening }, out);
  return new Map(
    Array.from({ length: count }, (_, i) => {
      const at = i * PLUME_FLOATS;
      return [`${out[at]},${out[at + 2]}`, out[at + 3]!] as const;
    }),
  );
};

/** The largest step of any plume between two pictures. */
const jump = (a: Map<string, number>, b: Map<string, number>): number =>
  Math.max(...[...a.keys(), ...b.keys()].map(k => Math.abs((a.get(k) ?? 0) - (b.get(k) ?? 0))));

test('no plume comes or goes in sight: on the way, with more or fewer allowed, towards evening', () => {
  const sites = smokingChimneys(town());
  for (let x = 600; x < 900; x += 0.5) {
    const here = strengths(sites, x, 40);
    expect(here.size).toBeLessThanOrEqual(41);
    expect(jump(here, strengths(sites, x + 0.5, 40))).toBeLessThan(0.05);
  }
  for (let most = 40; most > 1; most -= 0.05)
    expect(jump(strengths(sites, 800, most), strengths(sites, 800, most - 0.05))).toBeLessThan(
      0.15,
    );
  for (let evening = 0; evening < 1; evening += 0.01)
    expect(
      jump(strengths(sites, 800, 40, evening), strengths(sites, 800, 40, evening + 0.01)),
    ).toBeLessThan(0.15);
});

test('sight ends inside the detailed tiles, the only ones that know chimneys', () => {
  for (const quality of ['low', 'medium', 'high'] as const)
    expect(SMOKE[quality].reach).toBeLessThan(PAGE_REACH[quality].near);
});

test('one draw in winter behind the town, before the post-process; none in summer, indoors or switched off', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const order: string[] = [];
  let linked = 0;
  scene.onAfterDrawPhaseObservable.add(() => order.push('resolve'));
  const { context, view } = fakePass(
    fakeGl({
      drawArraysInstanced: (...a: number[]) => order.push(`smoke ${a[2]! / 6} ${a[3]}`),
      createProgram: () => ({ linked: ++linked }),
    }),
  );
  Object.assign(context, {
    raw: (work: () => unknown) => work(),
    features: createFeatureList(),
    frame: { ...context.frame, values: new Float32Array(FRAME_FLOATS) },
  });
  linked = 0;
  let allowed = false;
  const smoke = createSmokeLayer(scene, context, 'low', () => allowed);
  const frame = (townDrawn: boolean): string[] => {
    order.length = 0;
    if (townDrawn && smoke.ready()) smoke.prepare!(view);
    scene.onAfterDrawPhaseObservable.notifyObservers(scene);
    return [...order];
  };
  const before = seasonNow.winter;
  try {
    smoke.setTile('a', town());
    view.eye.set([800, 1.7, 700]);
    seasonNow.winter = false;
    expect(frame(true)).toEqual(['resolve']);
    seasonNow.winter = true;
    expect(frame(true)).toEqual(['resolve']);
    expect(linked).toBe(0);
    allowed = true;
    const [first, second] = frame(true);
    expect(first).toMatch(new RegExp(`^smoke ${SMOKE.low.puffs} \\d+$`));
    expect(smoke.plumes).toBeGreaterThan(3);
    expect(smoke.plumes).toBeLessThanOrEqual(SMOKE.low.plumes);
    expect(second).toBe('resolve');
    expect(frame(false)).toEqual(['resolve']);
    allowed = false;
    expect(frame(true)).toEqual(['resolve']);
    expect(smoke.plumes).toBe(0);
    allowed = true;
    expect(frame(true)).toHaveLength(2);
    smoke.setTile('a', null);
    expect(frame(true)).toEqual(['resolve']);
  } finally {
    seasonNow.winter = before;
    smoke.dispose();
    scene.dispose();
    engine.dispose();
  }
});
