// The fittings are built face by face. Many adjacent quads become exactly
// identical at their common corners after quantisation, including all normals,
// paint, moving-part bits and UVs. Share only *complete* packed records.
import { CAR_VERTEX_BYTES } from './car-format';

const WORDS = CAR_VERTEX_BYTES / Uint32Array.BYTES_PER_ELEMENT;

/** Rewrite indices in place. The packed vertices and index buffer are both owned by the caller. */
export function shareCarVertices(vertices: Uint8Array<ArrayBuffer>, indices: Uint32Array) {
  const count = vertices.length / CAR_VERTEX_BYTES;
  if (!indices.length) return new Uint8Array(0);
  const words = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4);
  // One open-addressed table per model, at most half full. Slots hold
  // new indices plus one so that zero always means free.
  const table = new Uint32Array(2 ** Math.ceil(Math.log2(Math.max(1, 2 * count))));
  const mask = table.length - 1;
  const remap = new Uint32Array(count);
  for (let i = 0; i < indices.length; i++) {
    const source = indices[i]!;
    if (source >= count) throw new RangeError('Car index outside vertex buffer');
    remap[source] = 1;
  }
  let kept = 0;
  for (let i = 0; i < count; i++) {
    if (!remap[i]) continue;
    const at = i * WORDS;
    const a = words[at]!,
      b = words[at + 1]!,
      c = words[at + 2]!,
      d = words[at + 3]!,
      e = words[at + 4]!;
    // Fold both halves of each word into the slot. Collisions always
    // compare all twenty bytes before using a previous index.
    const h =
      Math.imul(a ^ c, 0x9e3779b1) ^ Math.imul(b ^ d, 0x85ebca77) ^ Math.imul(e, 0xc2b2ae3d);
    let slot = (h ^ (h >>> 16)) & mask;
    while (table[slot]) {
      const dst = (table[slot]! - 1) * WORDS;
      if (
        words[dst] === a &&
        words[dst + 1] === b &&
        words[dst + 2] === c &&
        words[dst + 3] === d &&
        words[dst + 4] === e
      )
        break;
      slot = (slot + 1) & mask;
    }
    if (!table[slot]) {
      // The write cursor never passes i. Compact in place in the worker.
      const dst = kept * WORDS;
      words[dst] = a;
      words[dst + 1] = b;
      words[dst + 2] = c;
      words[dst + 3] = d;
      words[dst + 4] = e;
      table[slot] = ++kept;
    }
    remap[i] = table[slot]! - 1;
  }
  for (let i = 0; i < indices.length; i++) indices[i] = remap[indices[i]!]!;
  return kept === count ? vertices : vertices.slice(0, kept * CAR_VERTEX_BYTES);
}
