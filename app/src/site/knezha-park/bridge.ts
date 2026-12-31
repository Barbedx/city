import { type Point } from '../../render/bridge-railing-geometry';
import type { Batch } from './geometry';
import { at, FIRST, offset as edge, BAY_M, BAYS, CROSSING, END_M, HALF_WIDTH_M } from './plan';

const DECK = 0xb5a8a7;
const WHITE = 0xeeeae2,
  GREY = 0xb6b4b1,
  RUST = 0x884531;
const LOCKS = [0x995834, 0xb89754, 0x733d30, 0xa6998b, 0x65483a, 0xc1a482];
const RAIL_M = HALF_WIDTH_M - 0.05;
const STEPS = 12;
const arc = (n: number, sample: (t: number) => Point) =>
  Array.from({ length: n + 1 }, (_, i) => sample(i / n));

export function deck(ground: Batch, frame: Batch) {
  for (let i = 1; i < CROSSING.length; i++) {
    const a = CROSSING[i - 1]!,
      b = CROSSING[i]!;
    const bridge = i > FIRST && i <= BAYS + FIRST;
    const w = HALF_WIDTH_M;
    ground.slab(
      edge(a, -w),
      edge(a, w),
      edge(b, w),
      edge(b, -w),
      0.22,
      bridge ? DECK : 0xb9aea0,
      0x77716b,
    );
    if (!bridge) continue;
    // Darker weathered shoulders where water gathers against the iron.
    const strip = (t: number, v: number): Point =>
      edge(
        [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]) + 0.004, a[2] + t * (b[2] - a[2])],
        v,
      );
    for (const side of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const width = (k: number) => side * (1.23 + 0.12 * Math.sin(i * 8 + k));
        const v = side * 1.48;
        ground.quad(
          strip(j / 8, v),
          strip((j + 1) / 8, v),
          strip((j + 1) / 8, width(j + 1)),
          strip(j / 8, width(j)),
          0x887871,
          DECK,
        );
      }
    }

    for (const side of [-1, 1]) {
      const p = edge(a, w * side),
        q = edge(b, w * side);
      frame.bar(p, q, 0.067, 0x9a938b);
      frame.bar([p[0], p[1] - 0.22, p[2]], [q[0], q[1] - 0.22, q[2]], 0.095, 0x485762);
    }
  }
  for (const s of [-5, 5])
    for (const side of [-1, 1]) frame.bar(at(s, side, -2), at(s, side, -0.2), 0.32, 0x817d77);
}

// Coiled ends of the flat iron strip, mirrored either side of each crest.
function scrolls(
  batch: Batch,
  p: (t: number, h: number) => Point,
  base: number,
  amplitude: number,
) {
  const curl = [
    [0, 0.56],
    [0.02, 0.87],
    [0.05, 1],
    [0.08, 0.89],
    [0.18, 0.13],
    [0.21, 0],
    [0.236, 0.1],
    [0.25, 0.31],
    [0.23, 0.43],
    [0.205, 0.4],
  ] as const;
  for (const center of [0.25, 0.75])
    for (const sign of [-1, 1]) {
      batch.line(
        curl.map(([u, h]) => p(center + sign * u, base + amplitude * h)),
        0.015,
        WHITE,
      );
    }
}

/** A tilted lock body with the shackle passing through the iron, not a painted dot. */
function lock(batch: Batch, s: number, v: number, h: number, id: number, side: number) {
  const size = 0.048 + (id % 5) * 0.007;
  const tilt = (((id * 7) % 13) - 6) * 0.09;
  const p = (u: number, y: number, w = 0): Point =>
    at(
      s + size * (u * Math.cos(tilt) - y * Math.sin(tilt)),
      v + side * size * w,
      h + size * (u * Math.sin(tilt) + y * Math.cos(tilt)),
    );
  batch.line(
    arc(7, t => p(0, 0.61 * Math.sin(t * Math.PI) - 0.22, 0.48 * Math.cos(t * Math.PI))),
    0.011,
    id % 3 ? 0x78503c : GREY,
  );
  const body = LOCKS[id % LOCKS.length]!;
  batch.bar(p(-0.54, -0.57), p(0.54, -0.57), size * 0.69, body);
  batch.bar(p(-0.47, -0.31), p(0.47, -0.31), size * 0.18, 0xd2b996);
  batch.bar(p(0, -0.57, -0.38), p(0, -0.57, 0.38), 0.012, 0x392f27);
}

export function railing(frame: Batch, detail: Batch) {
  for (const side of [-1, 1]) {
    const v = side * RAIL_M;
    for (let i = 0; i <= BAYS; i++) {
      const s = i * BAY_M - END_M,
        id = i * 11 + (side + 1) * 7;
      frame.bar(at(s, v, 0), at(s, v, 1.12), 0.09, WHITE);
      detail.bar(at(s, v, 0.04), at(s, v, 0.075), 0.105, i % 3 ? GREY : RUST);
      detail.line(
        arc(10, t => at(s + 0.05 * Math.cos(t * Math.PI), v, 1.11 + 0.06 * Math.sin(t * Math.PI))),
        0.018,
        WHITE,
      );
      for (const sign of [-1, 1])
        lock(detail, s + sign * 0.042, v, 1.147, id + (sign + 1) * 2, side);
      if (i === BAYS) break;
      const p = (t: number, h: number): Point => {
        const a = at(s, v, h),
          b = at(s + BAY_M, v, h);
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      };
      const sag = (t: number) => 0.14 * 4 * t * (1 - t);
      const ribbon = (t: number, h: number) => p(t, h - sag(t));
      frame.line(
        arc(STEPS, t => ribbon(t, 1.065)),
        0.039,
        WHITE,
      );
      frame.line(
        arc(STEPS, t => ribbon(t, 0.853)),
        0.026,
        WHITE,
      );
      frame.bar(p(0, 0.12), p(1, 0.12), 0.035, WHITE);
      detail.bar(p(0, 0.25), p(1, 0.25), 0.022, WHITE);
      for (let k = 1; k < STEPS; k++) {
        const t = k / STEPS;
        detail.bar(p(t, 0.25), ribbon(t, k % 3 === 0 ? 1.065 : 0.853), 0.022, WHITE);
      }
      scrolls(detail, ribbon, 0.855, 0.207);
      scrolls(detail, p, 0.122, 0.126);
      for (let j = 0; j < (id * 3) % 8; j++) {
        const t = 0.09 + ((id * 13 + j * 9) % 80) / 100;
        const h = ribbon(t, j % 3 ? 0.853 : 1.065)[1] - at(s + t * BAY_M, v)[1];
        lock(detail, s + t * BAY_M, v, h, id + j, side);
      }
    }
  }
}
