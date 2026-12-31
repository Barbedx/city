// The closed box that the map lays for a goal becomes a net with an open mouth.
import { expect, test } from 'bun:test';
import { GOAL_NET, openGoals } from '../../src/render/city/goal-nets';
import type { PageLook } from '../../src/render/city/page-format';
import type { SourcePart } from '../../src/render/city/page-source';

type Corner = readonly [number, number, number];

/** Sides and top of an upright box, four corners each, as the generator lays them. */
function box(material: string, x: [number, number], y: [number, number], z: [number, number]) {
  const [[a, b], [low, high], [c, d]] = [x, y, z];
  const faces: [Corner, Corner[]][] = [
    [
      [0, 0, -1],
      [
        [a, low, c],
        [b, low, c],
        [b, high, c],
        [a, high, c],
      ],
    ],
    [
      [0, 0, 1],
      [
        [a, low, d],
        [b, low, d],
        [b, high, d],
        [a, high, d],
      ],
    ],
    [
      [-1, 0, 0],
      [
        [a, low, c],
        [a, low, d],
        [a, high, d],
        [a, high, c],
      ],
    ],
    [
      [1, 0, 0],
      [
        [b, low, c],
        [b, low, d],
        [b, high, d],
        [b, high, c],
      ],
    ],
    [
      [0, 1, 0],
      [
        [a, high, c],
        [b, high, c],
        [b, high, d],
        [a, high, d],
      ],
    ],
  ];
  return {
    node: 'n',
    material,
    look: 0,
    positions: Float32Array.from(faces.flatMap(([, corners]) => corners.flat())),
    normals: Float32Array.from(faces.flatMap(([n]) => [n, n, n, n].flat())),
    uv: null,
    ambient: null,
    indices: Uint16Array.from(faces.flatMap((_, f) => [0, 1, 2, 0, 2, 3].map(i => f * 4 + i))),
  } satisfies SourcePart;
}
const looks = () => [{ name: 'fence_mesh', colour: [0, 0, 0, 1] }] as unknown as PageLook[];
const post = (x: number) => box('fence_metal', [x - 0.06, x + 0.06], [0, 2.44], [-0.06, 0.06]);

test('the net has a back, two sides and a top, and no front', () => {
  const list = looks();
  const goal = box('fence_mesh', [-3, 3], [0, 2.44], [0.05, 1.65]);
  const parts = openGoals([goal, post(-3), post(3)], list);
  const net = parts.find(({ material }) => material === GOAL_NET)!;
  expect(net.indices.length).toBe(4 * 6);
  expect([...net.indices].some(v => v < 4)).toBe(false);
  expect(parts.find(({ material }) => material === 'fence_mesh')!.indices.length).toBe(0);
  expect(list[net.look]!.name).toBe(GOAL_NET);
  // Texture coordinates are metres, on the top as well.
  for (const face of [1, 4]) {
    const at = [0, 1, 2, 3].map(i => [
      net.uv![(face * 4 + i) * 2]!,
      net.uv![(face * 4 + i) * 2 + 1]!,
    ]);
    const size = [0, 1].map(k => Math.max(...at.map(p => p[k]!)) - Math.min(...at.map(p => p[k]!)));
    expect(size.sort()[1]!).toBeCloseTo(6, 3);
    expect(size[0]!).toBeCloseTo(face === 1 ? 2.44 : 1.6, 3);
  }
});

test('a mesh fence stays as it is', () => {
  const list = looks();
  const fence = box('fence_mesh', [-3, 3], [0, 1.1], [0, 0.07]);
  expect(openGoals([fence, post(-3), post(3)], list)[0]).toBe(fence);
  expect(list.length).toBe(1);
});
