import { expect, test } from 'bun:test';
import { decodeSurveyArt } from '../../src/survey-art';

function vegetation(cm: number) {
  const bytes = new Uint16Array([13, 0, 1, 0, 500, 900, 1500, cm, 550]).buffer;
  return decodeSurveyArt([['vegetation', bytes]]);
}

test('survey shrubs have ground-level foliage, not a scaled tree trunk', () => {
  const groups = vegetation(160);
  expect(groups.has(19)).toBe(false);
  const leaves = groups.get(21)!;
  expect(leaves.length).toBe(4 * 6 * 3);
  const ys = leaves.filter((_, i) => i % 3 === 1);
  expect(Math.min(...ys)).toBe(9);
  expect(Math.max(...ys)).toBeCloseTo(10.6);
});

test('existing survey trees retain trunks and twelve leaf cards', () => {
  const tree = vegetation(500);
  expect(tree.get(19)?.length).toBe(5 * 3 * 3);
  expect(tree.get(21)?.length).toBe(12 * 6 * 3);
  expect(vegetation(200).has(19)).toBe(true);
});
