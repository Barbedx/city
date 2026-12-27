import { expect, test } from 'bun:test';
import { readBridges } from '../../src/traffic/bridge-height';

test('the bridge index includes both sides, ramps and end caps across cell boundaries', () => {
  const rows = [[3, -96, -64, 10, 104, -64, 18]];
  const profile = readBridges(rows);
  expect(readBridges(rows)).toBe(profile);
  for (let x = -100; x <= 108; x++) {
    const t = Math.max(0, Math.min(1, (x + 96) / 200));
    const nearest = -96 + 200 * t;
    for (let dz = -4; dz <= 4; dz += 0.5) {
      const deck = Math.hypot(x - nearest, dz) <= 3.6 ? 10 + 8 * t : null;
      expect(profile.heightAt(x, -64 + dz)).toBe(deck);
    }
  }
  expect(profile.heightAt(-64, 0)).toBeNull();
  expect(profile.heightAt(NaN, -64)).toBeNull();
});

test('a very long span is checked without filling the whole grid and the highest deck wins', () => {
  const profile = readBridges([
    [3, [-20000, -20000, 14, 20000, 20000, 14]],
    [2, -10, 0, 12, 10, 0, 12],
    [2, 80, 80, 19, 90, 90, 19],
    [2, 80, 80, 11, 90, 90, 11],
    [2, 84, 84, 99, 84, 84, 99],
  ]);
  expect(profile.heightAt(0, 0)).toBe(14);
  expect(profile.heightAt(9, 0)).toBe(12);
  expect(profile.heightAt(85, 85)).toBe(19);
  expect(profile.heightAt(-1234, -1234)).toBe(14);
  expect(profile.heightAt(-1234, 1234)).toBeNull();
  expect(readBridges([[2, 0, 0, 4, 0, 20, 4]]).heightAt(0, 0)).toBe(4);
});
