import { expect, test } from 'bun:test';
import { buildGroundTile, surfaceHeightAt } from '../../src/drive/surface-arrays';
import { drapeBumps } from '../../src/render/city/ground/bumps';
import type { SourcePart } from '../../src/render/city/page-source';

/** A street 16 m wide that rises to a ridge in the middle, 0.6 m high. */
const street = () =>
  buildGroundTile([
    {
      material: 'road_major',
      positions: [-8, 0, -4, -8, 0, 4, 0, 0.6, 4, 0, 0.6, -4, 8, 0, 4, 8, 0, -4],
      indices: [0, 1, 2, 2, 3, 0, 3, 2, 4, 4, 5, 3],
    },
  ])!;

const TILE = [-8, -4, 8, 4] as const;

/** A level plate across the street and its upright front edge, as the map has them. */
function plate(half = 7, middle = 0, material = 'bump_yellow', y = 0.4): SourcePart {
  const [x, z, low] = [half, 1.65, y - 0.12];
  const corners = [
    [-x, y, -z, -x, y, z, x, y, z, x, y, -z],
    [-x, low, z, x, low, z, x, y, z, -x, y, z],
  ];
  return {
    node: '',
    material,
    look: 0,
    positions: Float32Array.from(corners.flat(), (v, i) => (i % 3 ? v : v + middle)),
    normals: Float32Array.from({ length: 24 }, (_, i) => Number(i % 3 === (i < 12 ? 1 : 2))),
    uv: null,
    ambient: new Uint8Array(8).fill(200),
    // The exporter turns and mixes triangles as it likes.
    indices: Uint16Array.of(2, 3, 0, 4, 5, 6, 1, 2, 0, 7, 4, 6),
  };
}

const area = ({ positions: p, indices }: SourcePart) => {
  let sum = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(i => indices[t + i]! * 3) as [number, number, number];
    const x = (v: number) => p[v]!;
    const z = (v: number) => p[v + 2]!;
    sum += ((x(b) - x(a)) * (z(c) - z(a)) - (x(c) - x(a)) * (z(b) - z(a))) / 2;
  }
  return sum;
};

test('a speed bump lies on a sloping street: no ground through it and no gap under it', () => {
  const ground = street();
  const part = plate();
  const before = area(part);
  drapeBumps([part], ground, TILE);
  const { positions: p, indices, normals, ambient } = part;
  for (let t = 0; t < indices.length; t += 3) {
    const v = [0, 1, 2].map(i => indices[t + i]!);
    if (v.some(i => normals[i * 3 + 1]! < 0.5)) continue;
    const middle = [0, 1, 2].map(k => v.reduce((sum, i) => sum + p[i * 3 + k]!, 0) / 3);
    const over = middle[1]! - surfaceHeightAt(ground, middle[0]!, middle[2]!)!;
    expect(over).toBeGreaterThan(0.08);
    expect(over).toBeLessThan(0.12);
  }
  // Its front edge still goes from the top down into the street.
  const edge = [...normals.keys()].filter(i => i % 3 === 2 && normals[i]! > 0.5);
  const heights = edge.map(i => p[i - 1]! - surfaceHeightAt(ground, p[i - 2]!, p[i]!)!);
  expect(Math.min(...heights)).toBeCloseTo(-0.02, 4);
  expect(Math.max(...heights)).toBeCloseTo(0.1, 4);
  // The outline and the side that faces up stay.
  expect(area(part)).toBeCloseTo(before, 3);
  expect([...ambient!].every(a => a === 200)).toBe(true);
});

/** Two parts as one, like the bumps of a tile. */
function joined(a: SourcePart, b: SourcePart): SourcePart {
  const both = (k: 'positions' | 'normals') => Float32Array.from([...a[k], ...b[k]]);
  return {
    ...a,
    positions: both('positions'),
    normals: both('normals'),
    ambient: Uint8Array.from([...a.ambient!, ...b.ambient!]),
    indices: Uint16Array.from([...a.indices, ...Array.from(b.indices, i => i + 8)]),
  };
}

/** Heights of what faces up, by place. */
function tops({ positions: p, normals }: SourcePart, from: number, to: number) {
  const found: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < p.length; i += 3)
    if (normals[i + 1]! > 0.5 && p[i]! >= from && p[i]! <= to)
      found.push({ x: p[i]!, y: p[i + 1]!, z: p[i + 2]! });
  return found;
}

test('a bump over the rim of its tile follows the slope there, its bands with it', () => {
  const ground = street();
  const yellow = joined(plate(2, -3), plate(2, 7));
  const black = joined(plate(0.5, -3, 'bump_black', 0.405), plate(0.5, 8, 'bump_black', 0.405));
  drapeBumps([yellow, black], ground, TILE);
  for (const part of [yellow, black])
    for (const { x, y } of tops(part, -8, 9)) expect(y).toBeCloseTo(0.7 - Math.abs(x) * 0.075, 4);
  expect(tops(yellow, 8.1, 9).length).toBeGreaterThan(0);
});

test('a bump with no street under some of it stays level, its bands with it, others do not', () => {
  // The street ends in the middle of the tile: only the bands of the second bump reach past it.
  const ground = street();
  const wide = [-8, -4, 40, 4] as const;
  const yellow = joined(plate(2, -3), plate(2, 20));
  const black = joined(plate(0.5, -3, 'bump_black', 0.405), plate(0.5, 20, 'bump_black', 0.405));
  drapeBumps([black, yellow], ground, wide);
  for (const [part, level] of [
    [yellow, 0.4],
    [black, 0.405],
  ] as const) {
    for (const { x, y } of tops(part, -8, 8)) expect(y).toBeCloseTo(0.7 - Math.abs(x) * 0.075, 4);
    const left = tops(part, 9, 40);
    expect(left).toHaveLength(4);
    for (const { y } of left) expect(y).toBeCloseTo(level, 5);
  }
});

test('a hole under one band keeps its whole bump level', () => {
  const holed = buildGroundTile([
    {
      material: 'road_major',
      positions: [
        -8, 0, -4, -8, 0, 4, 0, 0.6, 4, 0, 0.6, -4, 0.5, 0, -4, 0.5, 0, 4, 8, 0, 4, 8, 0, -4,
      ],
      indices: [0, 1, 2, 2, 3, 0, 4, 5, 6, 6, 7, 4],
    },
  ])!;
  // Corners and grid of the top miss the gap of half a metre, a corner of the band is in it.
  const yellow = plate(1.2, 0.6);
  const black = plate(0.35, 0.6, 'bump_black', 0.405);
  drapeBumps([yellow], holed, TILE);
  expect(tops(yellow, -8, 8).length).toBeGreaterThan(4);
  const again = plate(1.2, 0.6);
  drapeBumps([again, black], holed, TILE);
  expect(tops(again, -8, 8).map(({ y }) => y)).toEqual(Array(4).fill(Math.fround(0.4)));
  expect(tops(black, -8, 8)).toHaveLength(4);
});

test('a top or bands of an unknown shape leave both as they were', () => {
  for (const broken of [0, 1]) {
    const parts = [plate(), plate(0.5, 0, 'bump_black', 0.405)];
    parts[broken]!.indices = parts[broken]!.indices.subarray(0, 9);
    const before = structuredClone(parts);
    drapeBumps(parts, street(), TILE);
    expect(parts).toEqual(before);
  }
});
