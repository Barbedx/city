import type { Point } from '../../render/bridge-railing-geometry';
import type { Batch } from './geometry';

// Mint shop below the eastern balconies of Parkova 1. Dress only the existing
// single-storey wing (732454024), not the apartment building above and behind it.
export function shop(batch: Batch) {
  const p = (u: number, h: number, out: number): Point => [
    364.19 - u * 0.987 - out * 0.158,
    26.34 + h,
    490.7 + u * 0.158 - out * 0.987,
  ];
  function panel(u: number, h: number, w: number, rise: number, out: number, color: number) {
    batch.quad(p(u, h, out), p(u, h + rise, out), p(u + w, h + rise, out), p(u + w, h, out), color);
  }
  panel(0, -0.24, 30, 3.07, 0.1, 0x71c3af);
  panel(0, 2.81, 30, 0.12, 0.32, 0x38685f);
  panel(0, -0.12, 30, 0.37, 0.15, 0x63716e);
  for (let i = 0; i < 8; i++) {
    const x = 3.5 + i * 3.2,
      sill = i === 0 ? 0.04 : 0.62;
    panel(x, sill, 2.48, 2.48 - sill, 0.18, 0xe5eee6);
    for (const offset of [0.09, 1.29])
      panel(x + offset, sill + 0.09, 1.1, 2.3 - sill, 0.23, i % 3 ? 0x536972 : 0x415964);
    panel(x, 1.97, 2.48, 0.075, 0.265, 0xdbe4e1);
  }
  batch.quad(p(0, 0, 0.1), p(0, 2.84, 0.1), p(0, 2.84, -9), p(0, 0, -9), 0x6eb5a2);
}
