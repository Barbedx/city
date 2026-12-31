import { test, expect } from 'bun:test';
import { createCityCollision } from '../../src/drive/city-collision';
import { createCityWalker } from '../../src/drive/onfoot';
import { createWaterField } from '../../src/drive/water-field';
import { at, END_M, withFootbridge } from '../../src/site/knezha-park/plan';

const base = {
  spawn: { x: 0, z: 0, yaw: 0 },
  buildings: [],
  terrain: {
    x0: 300,
    z0: 300,
    cell: 200,
    n: 1,
    heights: [
      [23, 23],
      [23, 23],
    ],
  },
};
const city = createCityCollision(withFootbridge(base));

test('Knezha: rails stop the walker on either side without obstructing the deck', () => {
  expect(base.buildings).toHaveLength(0);
  for (const side of [-1, 1]) {
    const [x, , z] = at(0, side * 1.15);
    expect(city.collideCircle(x, z, 0.38).hit).toBeTrue();
  }
});
for (const dir of [-1, 1])
  test(`Knezha: cross the river without wading (${dir})`, () => {
    const water = createWaterField();
    water.addTile(
      'river',
      new Float32Array([
        400, 24.4, 384, 450, 24.4, 384, 400, 24.4, 402, 450, 24.4, 384, 450, 24.4, 402, 400, 24.4,
        402,
      ]),
    );
    const walker = createCityWalker(city, water);
    const [x, , z] = at(-dir * (END_M + 1), 0),
      [tx, , tz] = at(dir * (END_M + 1), 0);
    const yaw = Math.atan2(x - tx, z - tz);
    walker.place(x, z, yaw);
    for (let i = 0; i < 900 && (walker.get().z - tz) * dir < 0; i++) {
      walker.step({ forward: 1, strafe: 0, yaw, seq: i, buttons: 0 }, 1 / 60);
      const state = walker.get();
      expect(state.y).toBeGreaterThan(24.7);
      expect(state.y).toBeCloseTo(city.deckAt(state.x, state.z)!, 0);
    }
    expect((walker.get().z - tz) * dir).toBeGreaterThanOrEqual(0);
  });
