import { expect, test } from 'bun:test';
import { boxFromPose, createCityCollision } from '../../src/drive/city-collision';
import { createCityWalker } from '../../src/drive/onfoot';
import { createWaterField } from '../../src/drive/water-field';
import { BUTTON } from '../../src/game/state';
import { carDimensions } from '../../src/traffic/car-model';
import { createTrafficPath } from '../../src/traffic/traffic-path';

// Dykalova, straightened: the OSM gap is only 7.8 m for an 18 m deck.
const surface = {
  terrain: {
    x0: -200,
    z0: -200,
    cell: 400,
    n: 1,
    heights: [
      [0, 0],
      [0, 0],
    ],
  },
  roads: [
    [
      'residential',
      [
        [-120, 0],
        [-11, 0],
        [-3.9, 0],
      ],
    ],
    [
      'residential',
      [
        [3.9, 0],
        [120, 0],
      ],
    ],
  ],
  carStops: [-9.9, 9.9].map(x => [
    x + 0.3,
    -3.5,
    x + 0.3,
    3.5,
    x - 0.3,
    3.5,
    x - 0.3,
    -3.5,
    0,
    1.2,
  ]),
  bridges: [[1.2, -30, 0, 0, -9, 0, 0, 0, 0, 0.5, 9, 0, 0, 30, 0, 0]],
  buildings: [-1.45, 1.45].map(z => [
    -9,
    z - 0.275,
    9,
    z - 0.275,
    9,
    z + 0.275,
    -9,
    z + 0.275,
    0,
    1.7,
  ]),
};
for (const dir of [1, -1] as const) {
  test(`traffic turns on dry land before the footbridge (${dir})`, () => {
    const path = createTrafficPath(surface, 1);
    const edge = dir === 1 ? 0 : 1;
    path.place(0, edge, dir === 1 ? path.graph.edges[edge]!.length - 30 : 30, dir);
    let nearest = Infinity;
    for (let i = 0; i < 800; i++) {
      path.update(1 / 60, { x: 0, z: 0 });
      nearest = Math.min(nearest, -dir * path.cars[0]!.x);
    }
    expect(nearest).toBeGreaterThan(12);
    expect(nearest).toBeLessThan(18);
    expect(-dir * path.cars[0]!.x).toBeGreaterThan(nearest + 5);
  });
  test(`walker clears the fixed wooden rail (${dir})`, () => {
    const city = createCityCollision(surface);
    const walker = createCityWalker(city, createWaterField());
    walker.place(0, 0, 0);
    for (let i = 0; i < 100; i++)
      walker.step(
        { forward: 1, strafe: 0, yaw: dir > 0 ? 0 : Math.PI, seq: i, buttons: BUTTON.JUMP },
        1 / 60,
      );
    expect(-dir * walker.get().z).toBeGreaterThan(2);
    expect(city.collideCircle(0, dir * 1.15, 0.38).hit).toBeTrue();
  });
}
test('the whole Microlino fits the opening, but not beside it or on a narrower deck', () => {
  const city = createCityCollision(surface);
  const { length, width } = carDimensions('hatchback', 'microlino');
  const withMirrors = 1.61;
  const at = (x: number, z = 0) => boxFromPose(x, z, -Math.PI / 2, length / 2, width / 2);
  for (let x = -12; x <= 12; x += 0.1)
    expect(city.collideBody(at(x), false, withMirrors).hit).toBeFalse();
  expect(city.collideBody(at(9.9, 2.6), false, withMirrors).hit).toBeTrue();
  expect(city.collideBody(at(9.9, 0.32), false, withMirrors).hit).toBeTrue();
  expect(
    city.collideBody(boxFromPose(9.9, 0, 0, length / 2, width / 2), false, withMirrors).hit,
  ).toBeTrue();
  expect(city.collideBody(at(9.9)).hit).toBeTrue();
  expect(city.collideBody(at(0, 0.45), false, withMirrors).hit).toBeTrue();
  const narrow = createCityCollision({ ...surface, bridges: [[0.8, -10, 0, 0, 10, 0, 0]] });
  expect(narrow.collideBody(at(9.9), false, withMirrors).hit).toBeTrue();
});
