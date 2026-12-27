import { expect, test } from 'bun:test';
import { createCarShadow } from '../../src/render/cars/car-shadow';
import { createCarStock } from '../../src/render/cars/car-stock';
import { createMemoryLedger } from '../../src/render/city/memory-ledger';
import { createFrameBlock, FRAME } from '../../src/render/light/frame-block';
import { fakeGl } from './city-fake-gl';
import { fakePass } from './city-pass-fixture';

test('a shadow follows the model and sun direction without reprojecting on each metre of travel', () => {
  const counts: number[] = [];
  const gl = fakeGl({ drawElements: (_: number, n: number) => counts.push(n) });
  const frame = createFrameBlock(gl);
  const memory = createMemoryLedger();
  const context = { ...fakePass(gl).context, frame, memory };
  const shadow = createCarShadow(context, createCarStock(context));
  const axes = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const model = { offset: 12, count: 60, solid: 54, row: 1 };
  frame.values.set([0.6, 0.8, 0, 0], FRAME.sun);
  expect(shadow.update()).toBe(false);
  expect(shadow.request(model, axes)).toBe(false);
  expect(shadow.update()).toBe(true);
  for (let i = 0; i < 30; i++) {
    axes[14] = i;
    expect(shadow.request(model, axes)).toBe(true);
    expect(shadow.update()).toBe(false);
  }
  axes[0] = 0;
  axes[2] = 1;
  axes[8] = -1;
  axes[10] = 0;
  expect(shadow.request(model, axes)).toBe(false);
  expect(shadow.update()).toBe(true);
  const replacement = { ...model, count: 90 };
  expect(shadow.request(replacement, axes)).toBe(false);
  expect(shadow.update()).toBe(true);
  frame.values.set([0, 1, 0, 0], FRAME.sun);
  expect(shadow.request(replacement, axes)).toBe(false);
  expect(shadow.update()).toBe(true);
  frame.values[FRAME.sun + 3] = 1;
  expect(shadow.request(model, axes)).toBe(false);
  expect(shadow.update()).toBe(false);
  expect(counts).toEqual([60, 60, 90, 90]);
  shadow.dispose();
  expect(memory.total()).toBe(0);
});
