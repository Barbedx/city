import { describe, expect, test } from 'bun:test';
import {
  CORRIDOR_BOUNDS,
  corridorLanding,
  corridorPlaces,
  corridorRoutes,
  corridorSettlement,
} from '../../src/app/corridor-navigation';

describe('intercity navigation', () => {
  test('landings to the Рублівка settlements reach their roads inside the settlement', () => {
    for (const name of ['Велика Рублівка', 'Мала Рублівка']) {
      const place = corridorPlaces.find(place => place.name === name)!;
      expect(corridorRoutes.poltava.nearest(place.x, place.z).distance).toBeGreaterThan(1000);
      const landing = corridorLanding(place)!;
      expect(landing.corridor).toBe('poltava');
      expect(landing.distance).toBeLessThan(place.radius);
      expect(corridorSettlement(landing.x, landing.z)).toBe(name);
    }
  });

  test('the overview contains both routes and their destination markers', () => {
    const { x0, z0, size } = CORRIDOR_BOUNDS;
    for (const [name, corridor] of [
      ['Полтава', 'poltava'],
      ['Суми', 'sumy'],
    ] as const) {
      const place = corridorPlaces.find(place => place.name === name)!;
      const landing = corridorLanding(place)!;
      expect(landing.corridor).toBe(corridor);
      expect(corridorSettlement(landing.x, landing.z)).toBe(name);
      for (const { x, z } of [...corridorRoutes[corridor].segments, place, landing]) {
        expect(x).toBeWithin(x0, x0 + size);
        expect(z).toBeWithin(z0, z0 + size);
      }
    }
  });
});
