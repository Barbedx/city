import type { Point } from '../../render/bridge-railing-geometry';
import type { Batch } from './geometry';

const IRON = 0x292d35,
  WOOD = 0x86503b,
  BLUE = 0x295798,
  RED = 0xc53d30,
  GOLD = 0xffb323,
  STONE = 0xb4aca1;

function bench(batch: Batch, x: number, y: number, z: number) {
  const p = (u: number, h: number, v: number): Point => [x + u, y + h, z + v];
  for (const u of [-0.88, 0.88]) {
    batch.bar(p(u, -0.1, 0.22), p(u, 0.87, 0.22), 0.065, IRON);
    batch.bar(p(u, -0.1, -0.2), p(u, 0.63, -0.2), 0.065, IRON);
    batch.bar(p(u, 0.63, -0.2), p(u, 0.63, 0.22), 0.06, IRON);
  }
  for (const v of [-0.16, 0, 0.16]) batch.box(p(0, 0.42, v), 1.88, 0.06, 0.14, WOOD);
  for (const h of [0.63, 0.8]) batch.box(p(0, h, 0.22), 1.8, 0.14, 0.055, WOOD);
  batch.box(p(1.5, 0.28, 0), 0.35, 0.6, 0.32, IRON);
  batch.box(p(1.5, 0.57, 0), 0.4, 0.06, 0.38, 0x494644);
}

function globe(batch: Batch, x: number, y: number, z: number) {
  batch.bar([x, y - 0.2, z], [x, y + 3.12, z], 0.067, IRON);
  batch.box([x, y + 0.27, z], 0.16, 0.64, 0.16, IRON);
  batch.box([x, y + 3.06, z], 0.17, 0.15, 0.17, IRON);
  const p = (u: number, v: number): Point => {
    const a = (u * Math.PI) / 4,
      b = (v * Math.PI) / 6,
      r = 0.218 * Math.cos(b);
    return [x + r * Math.cos(a), y + 3.29 + 0.218 * Math.sin(b), z + r * Math.sin(a)];
  };
  for (let i = 0; i < 8; i++)
    for (let j = -3; j < 3; j++)
      batch.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), 0xfff9e7);
}

function tower(batch: Batch, x: number, z: number, colour: number) {
  const p = (u: number, h: number, v: number): Point => [x + u, 24.48 + h, z + v];
  for (const u of [-0.83, 0.83])
    for (const v of [-0.83, 0.83]) batch.bar(p(u, -0.05, v), p(u, 3.35, v), 0.11, GOLD);
  batch.box(p(0, 1.53, 0), 1.8, 0.15, 1.8, BLUE);
  for (const s of [-1, 1]) {
    batch.box(p(0.83 * s, 2.01, 0), 0.09, 0.86, 1.68, colour);
    batch.slab(p(-1, 3.29, s), p(-1, 4, 0), p(1, 4, 0), p(1, 3.29, s), 0.1, colour);
  }
  batch.slab(
    p(-0.52, 1.6, -0.86),
    p(0.52, 1.6, -0.86),
    p(0.52, 0.2, -3.6),
    p(-0.52, 0.2, -3.6),
    0.09,
    0xe1e2e0,
  );
  for (const s of [-1, 1]) {
    batch.bar(p(0.55 * s, 1.7, -0.86), p(0.55 * s, 0.29, -3.6), 0.14, BLUE);
    batch.bar(p(0.5 * s, 1.6, 0.9), p(0.5 * s, 0, 2.6), 0.1, RED);
  }
  for (let i = 0; i < 6; i++) batch.box(p(0, 1.43 - i * 0.25, 1.08 + i * 0.27), 1, 0.1, 0.22, GOLD);
}

function playground(ground: Batch, batch: Batch) {
  // Inside 443081832. Leave the centre open to the paths from either end.
  ground.box([340.5, 24.12, 422.7], 34, 0.71, 12, 0xbc9b77);
  tower(batch, 336, 422, BLUE);
  tower(batch, 341, 422, GOLD);
  batch.box([338.5, 25.98, 422], 3.25, 0.16, 1, RED);
  for (const z of [421.5, 422.5]) {
    batch.bar([336, 26.85, z], [341, 26.85, z], 0.075, BLUE);
    for (let i = 1; i < 12; i++)
      batch.bar([336.7 + i * 0.3, 26, z], [336.7 + i * 0.3, 26.85, z], 0.05, GOLD);
  }
  for (const x of [348, 353])
    for (const z of [420.6, 423.4]) batch.bar([x, 24.47, z], [x, 27.25, 422], 0.11, RED);
  batch.bar([347.7, 27.25, 422], [353.3, 27.25, 422], 0.14, GOLD);
  for (const x of [349.35, 351.65]) {
    for (const s of [-0.32, 0.32]) batch.bar([x + s, 27.25, 422], [x + s, 25, 421.8], 0.034, IRON);
    batch.box([x, 25, 421.8], 0.7, 0.09, 0.38, BLUE);
  }
  for (let i = 0; i < 22; i++) {
    if (i === 10 || i === 11) continue;
    const x = 324 + i * 1.5;
    batch.line(
      [
        [x, 24.4, 417],
        [x, 25.12, 417],
        [x + 0.16, 25.29, 417],
        [x + 1.3, 25.29, 417],
        [x + 1.46, 25.12, 417],
        [x + 1.46, 24.4, 417],
      ],
      0.055,
      BLUE,
    );
  }
}

export function riverside(ground: Batch, batch: Batch) {
  // The original path is buried in the raised river bank. Resurface the walk and its fork.
  const walk: Point[] = [
    [311, 24.97, 410],
    [342, 24.82, 412],
    [378, 24.84, 411],
    [396, 24.65, 413],
    [414.5, 24.55, 414.7],
  ];
  for (let i = 1; i < walk.length; i++) {
    const p = ([x, y, z]: Point, s: number): Point => [x, y, z + s * 1.05];
    const a = walk[i - 1]!,
      b = walk[i]!;
    ground.slab(p(a, -1), p(a, 1), p(b, 1), p(b, -1), 0.32, STONE);
  }
  ground.slab(
    [385, 24.8, 411.8],
    [387, 24.8, 411.8],
    [382, 24.26, 423],
    [380, 24.26, 423],
    0.32,
    STONE,
  );
  ground.slab(
    [380, 24.26, 423],
    [382, 24.26, 423],
    [379, 24.46, 432],
    [377, 24.46, 432],
    0.26,
    STONE,
  );
  for (const x of [328, 364, 378, 398])
    bench(batch, x, x === 398 ? 24.48 : 24.57, x === 398 ? 415.3 : 413.7);
  for (const [x, y, z] of [
    [316, 24.68, 412],
    [335, 24.6, 414],
    [359, 24.59, 414],
    [374, 24.62, 413],
    [392, 24.55, 414.9],
    [408, 24.55, 416],
    [411, 24.05, 426],
    [406, 24.61, 440],
  ] as const)
    globe(batch, x, y, z);
  // Notice board with back braces at the junction.
  for (const x of [388.5, 389.65])
    for (const dz of [-0.36, 0.36]) batch.bar([x, 24.39, 415 + dz], [x, 26.71, 415], 0.057, IRON);
  batch.box([389.07, 25.91, 415], 1.25, 1.62, 0.14, IRON);
  batch.box([389.07, 25.91, 414.92], 1.1, 1.45, 0.035, 0xd6d1bb);
  for (let i = 0; i < 7; i++) {
    const x = 404.8 - i * 0.56,
      y = 24.61 + i * 0.09,
      z = 437 + i * 1.22;
    const step = (s: number, t: number): Point => [
      x + s * 1.88 - t * 0.28,
      y,
      z + s * 0.86 + t * 0.61,
    ];
    ground.slab(step(-1, -1), step(-1, 1), step(1, 1), step(1, -1), 0.36, STONE, 0x77665c);
  }
  playground(ground, batch);
}
