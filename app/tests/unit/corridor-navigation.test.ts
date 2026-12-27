import { describe, expect, test } from 'bun:test';
import {
  CORRIDOR_BOUNDS,
  corridorLanding,
  corridorPlaces,
  corridorRoutes,
  corridorSettlement,
  corridorStreet,
  insideCorridorPlace,
} from '../../src/app/corridor-navigation';
import { planSigns } from '../../src/app/corridor-signs';

describe('intercity navigation', () => {
  test('landings to the Рублівка settlements reach their roads inside the settlement', () => {
    for (const name of ['Велика Рублівка', 'Мала Рублівка']) {
      const place = corridorPlaces.find(place => place.name === name)!;
      expect(corridorRoutes.poltava!.nearest(place.x, place.z).distance).toBeGreaterThan(1000);
      const landing = corridorLanding(place)!;
      expect(landing.corridor).toBe('poltava');
      expect(landing.distance).toBeLessThan(place.radius);
      expect(corridorSettlement(landing.x, landing.z)).toBe(name);
    }
  });

  test('street names resolve in surveyed cities and towns', () => {
    for (const [name, street] of [
      ['Полтава', 'вулиця Соборності'],
      ['Суми', 'Покровська площа'],
      ['Тростянець', 'Благовіщенська вулиця'],
    ] as const) {
      const place = corridorPlaces.find(place => place.name === name)!;
      const landing = corridorLanding(place)!;
      expect(corridorStreet(landing.x, landing.z)).toBe(street);
    }
  });

  test('Sumy suppresses its own destination within the real boundary', () => {
    const sumy = corridorPlaces.find(place => place.name === 'Суми')!;
    const x = -1438.864,
      z = -63781.248;
    expect(Math.hypot(x - sumy.x, z - sumy.z)).toBeGreaterThan(5000);
    expect(insideCorridorPlace(sumy, x, z)).toBe(true);
    expect(insideCorridorPlace(sumy, 3000, -60500)).toBe(false);
    const signs = planSigns('sumy', sumy.name);
    const towardsSumy = signs.filter(
      sign => sign.kind === 'direction' && sign.text.includes('Суми'),
    );
    expect(towardsSumy.length).toBeGreaterThan(0);
    for (const sign of towardsSumy) expect(insideCorridorPlace(sumy, sign.x, sign.z)).toBe(false);
    expect(signs.some(sign => sign.text.includes('Охтирка') && sign.kind === 'direction')).toBe(
      true,
    );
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
      for (const { x, z } of [...corridorRoutes[corridor]!.segments, place, landing]) {
        expect(x).toBeWithin(x0, x0 + size);
        expect(z).toBeWithin(z0, z0 + size);
      }
    }
  });
});
