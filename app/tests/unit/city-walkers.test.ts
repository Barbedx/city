import { expect, test } from 'bun:test';
import { loadOf, support } from '../../src/render/avatars/body-load';
import { BONE, PEOPLE_BONES } from '../../src/render/avatars/people-bones';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import { advanceErrand, errand, joinErrand } from '../../src/render/pedestrian-errand';

test('age and carried weight affect support, pace and stride', () => {
  for (const shape of ['manHeavy', 'womanHeavy', 'elderMan', 'elderWoman']) {
    const profile = loadOf(PEOPLE_VARIANTS.find(v => v.shape === shape)!)!;
    expect(profile.stride).toBeLessThan(1);
    expect(profile.pace).toBeLessThan(1);
    if (shape.endsWith('Heavy')) {
      expect(profile.extraKg).toBeWithin(20, 31);
      expect(profile.age).toBeWithin(40, 51);
    }
    const local = new Float32Array(PEOPLE_BONES.length * 3);
    support(local, profile);
    expect(local[3 * BONE.thigh_l]).toBeGreaterThan(0);
    expect(local[3 * BONE.thigh_r]).toBe(-local[3 * BONE.thigh_l]!);
  }
});

test('a family gets the same outing, pauses once and heads back', () => {
  const parent = errand(83, 'woman', false),
    child = errand(84, 'girl', false);
  expect(errand(83, 'woman', false)).toEqual(parent);
  joinErrand(parent, child, 'woman', 'girl', false);
  expect(child.party).toBe('family');
  expect(parent.group).toBe(child.group);
  expect(child.goal).toBe('escort');
  expect(advanceErrand(parent, 1)).toBe(0);
  expect(advanceErrand(parent, child.remaining)).toBe(parent.stopS);
  expect(advanceErrand(parent, 100)).toBe(0);
});
