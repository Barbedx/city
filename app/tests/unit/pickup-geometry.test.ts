import { expect, test } from 'bun:test';
import {
  cybertruckGeometry,
  CYBERTRUCK_AXLES,
  CYBERTRUCK_WHEEL,
} from '../../src/drive/hero/cybertruck-geometry';
import { partClassByte, WHEEL_KIND } from '../../src/traffic/car-parts';

test('pickup has a glazed cabin, moving wheels and outward-facing arch trim on both sides', () => {
  const { positions: p, normals: n, indices, colours, wheels } = cybertruckGeometry();
  expect(indices.every(i => i < p.length / 3)).toBe(true);
  expect(colours.some((b, i) => i % 4 === 3 && b === partClassByte('glass'))).toBe(true);
  for (const [axle, z] of CYBERTRUCK_AXLES.entries()) {
    for (const side of [-1, 1]) {
      const kind = axle === 0 ? WHEEL_KIND.front : WHEEL_KIND.rear;
      let spinning = false,
        arch = false;
      for (let i = 0; i < p.length / 3; i++) {
        const x = p[3 * i]! * side;
        if (x < 0) continue;
        if (wheels[4 * i + 3] === kind && wheels[4 * i + 2] === z) spinning = true;
        if (Math.abs(p[3 * i + 2]! - z) > CYBERTRUCK_WHEEL.radius) continue;
        if (
          x > 1 &&
          p[3 * i + 1]! > 2 * CYBERTRUCK_WHEEL.radius &&
          n[3 * i]! * side > 0.95 &&
          colours[4 * i + 3] === partClassByte('trim')
        )
          arch = true;
      }
      expect(spinning).toBe(true);
      expect(arch).toBe(true);
    }
  }
});
