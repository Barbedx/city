import { expect, test } from 'bun:test';
import { CAR_VERTEX_BYTES } from '../../src/render/cars/car-format';
import { shareCarVertices } from '../../src/render/cars/car-vertices';

test('copies exactly the referenced records, including each bit of the car vertex format', () => {
  const stride = CAR_VERTEX_BYTES;
  expect(stride).toBe(5 * Uint32Array.BYTES_PER_ELEMENT);
  const bits = stride * 8;
  const count = bits + 1;
  const old = new Uint8Array((count * 2 + 1) * stride);
  old.fill(255, 0, stride); // never indexed
  for (let i = 1; i <= bits; i++) {
    old[(1 + i) * stride + ((i - 1) >> 3)] = 1 << ((i - 1) & 7);
  }
  old.set(old.subarray(stride, (1 + count) * stride), (1 + count) * stride);
  const input = Uint32Array.from({ length: 2 * count }, (_, i) => 2 * count - i);
  const indices = input.slice();
  const packed = shareCarVertices(old.slice(), indices);
  expect(packed.byteLength).toBe(count * stride);
  expect(packed.buffer.byteLength).toBe(packed.byteLength);
  for (let i = 0; i < indices.length; i++) {
    const from = input[i]! * stride,
      to = indices[i]! * stride;
    expect(packed.subarray(to, to + stride)).toEqual(old.subarray(from, from + stride));
  }
});

test('different corners survive even when they land in the same slot', () => {
  // The slot calculation folds the first and third words together.
  const words = new Uint32Array(5 * 80);
  for (let i = 0; i < 80; i++) words[i * 5] = words[i * 5 + 2] = i % 40;
  const indices = Uint32Array.from({ length: 80 }, (_, i) => i);
  const packed = shareCarVertices(new Uint8Array(words.buffer), indices);
  expect(packed.byteLength).toBe(40 * CAR_VERTEX_BYTES);
  expect(indices.subarray(40)).toEqual(indices.subarray(0, 40));
  expect(new Set(indices).size).toBe(40);
});

test('empty meshes have no upload and out-of-range indices never alias the first vertex', () => {
  const one = new Uint8Array(CAR_VERTEX_BYTES);
  expect(shareCarVertices(one, new Uint32Array())).toHaveLength(0);
  expect(() => shareCarVertices(one, new Uint32Array([0, 2, 0]))).toThrow(RangeError);
});
