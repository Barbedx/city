import { expect, test } from 'bun:test';
import { matches } from '../../src/ui/dashboard/search';
import { launchSettings } from '../../src/start/launch-settings';

test('Ukrainian menu search ignores case, repeated spaces, apostrophes and word order', () => {
  expect(matches('  ЗВУК   гучніс ', 'Гучність звуку')).toBe(true);
  expect(matches("здоров'я", 'Здоровʼя')).toBe(true);
  expect(matches('радіо гуч', 'Гучність радіо')).toBe(true);
  expect(matches('радіо гуч', 'Гучність')).toBe(false);
  expect(matches(' ', 'Графіка')).toBe(true);
});

test('each launch override is replaced independently by its saved choice', () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } as unknown as Storage;
  const changed: string[] = [];
  const port = launchSettings(
    storage,
    '?quality=film&time=night&season=winter&weather=fog&camera=orbit&minimal=0&touch=1&audio=0',
    key => changed.push(key),
  );
  expect(port.quality.get()).toBe('high');
  expect(port.time.get()).toBe('night');
  expect(port.camera.get()).toBe('orbit');
  expect(port.touch.get()).toBe('on');
  expect(port.minimal.get()).toBe(false);
  expect(port.sound.get()).toBe(false);
  port.sound.set(true);
  port.weather.set('rain');
  port.time.set('day');
  expect(changed).toEqual(['audio', 'weather', 'time']);
  expect(port.sound.get()).toBe(true);
  expect(port.weather.get()).toBe('rain');
  expect(port.time.get()).toBe('day');
  expect(port.season.get()).toBe('winter');
});
