import { squareName } from '../../src/site/yaroslavskoho/square';
import { test, expect } from 'bun:test';
import type { TileSource } from '../../src/render/city/page-source';
import { paintYaroslavskoho } from '../../src/site/yaroslavskoho/mural';

function shop(x: number, z: number, length: number): TileSource {
  const vertices: number[] = [];
  const indices: number[] = [];
  function panel(start: number, end: number, y: number, height: number) {
    const base = vertices.length / 3;
    for (const [u, v] of [
      [start, y],
      [end, y],
      [end, y + height],
      [start, y + height],
    ] as const)
      vertices.push(x + u / Math.sqrt(10), v, z - (3 * u) / Math.sqrt(10));
    for (const i of [0, 1, 2, 0, 2, 3]) indices.push(base + i);
  }
  panel(0, length, 29.38, 6.9);
  panel(1, 2.1, 29.84, 2.2);
  panel(4, 6.2, 31.19, 1.89);
  panel(9, 11.2, 31.19, 1.89);
  return {
    looks: [],
    parts: [
      {
        node: 'shop',
        material: 'kit_atlas',
        look: 0,
        positions: Float32Array.from(vertices),
        indices: Uint16Array.from(indices),
        normals: Float32Array.from(
          Array(vertices.length / 3)
            .fill([3 / Math.sqrt(10), 0, 1 / Math.sqrt(10)])
            .flat(),
        ),
        ambient: null,
        uv: null,
      },
    ],
  };
}
for (const [x, z, length] of [
  [537.77, 887.37, 13.94],
  [537.65, 884.7, 12.46],
] as const) {
  test(`Yaroslavskoho 15: keep the door and last window clear on the ${length} m wall`, () => {
    const tile = shop(x, z, length);
    paintYaroslavskoho(tile);
    expect(tile.parts).toHaveLength(2);
    const wall = tile.parts[0]!;
    expect(wall.indices).toHaveLength(18);
    expect(wall.indices).toContain(12);
    expect(wall.positions[12]!).toBeGreaterThan(tile.parts[1]!.positions[3]!);
    expect(tile.parts[1]!.positions[0]).toBeCloseTo(x, 1);
    expect(tile.parts[1]!.positions[2]).toBeCloseTo(z, 1);
  });
}
test('Yaroslavskoho 15: no mural or missing openings on a neighbouring shop', () => {
  const tile = shop(541, 886, 13.94);
  paintYaroslavskoho(tile);
  expect(tile.parts).toHaveLength(1);
  expect(tile.parts[0]!.indices).toHaveLength(24);
});

test('Torhova Square stops at the edge of Yaroslavskoho', () => {
  expect(squareName(495, 860)).toBe('Торгова площа');
  expect(squareName(513.2, 884.9)).toBeNull();
  expect(squareName(478, 864)).toBeNull();
  expect(squareName(558.6, 902.2)).toBeNull();
});
