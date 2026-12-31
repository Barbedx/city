import type { ArmPose } from '../render/avatars/crowd-pose';

// Sparse records, indexed only for the five minutes currently on screen and the next page.
const PAGE = 3000,
  RECORD = 29,
  ROWS = 36;
export function indexPoses(file: ArrayBuffer) {
  const data = new DataView(file);
  if (file.byteLength % RECORD) throw new Error('Invalid body page');
  const offsets = new Uint32Array(PAGE * ROWS);
  for (let i = 0; i < file.byteLength; i += RECORD)
    offsets[data.getUint16(i, true) * ROWS + data.getUint8(i + 2)] = i + 3;
  return { data, offsets };
}
export function footballMotion(signal: AbortSignal) {
  const pages = new Map<number, ReturnType<typeof indexPoses> | null>();
  let current = 0;
  function load(id: number) {
    if (pages.has(id) || id > 20) return;
    pages.set(id, null);
    void fetch(`/football/body-${id}.bin`, { signal })
      .then(r => r.arrayBuffer())
      .then(file => {
        if (!signal.aborted && pages.has(id)) pages.set(id, indexPoses(file));
      })
      .catch(error => {
        if (!signal.aborted) console.warn('Football pose:', error);
      });
  }
  return {
    seek(frame: number) {
      current = Math.floor(frame / PAGE);
      for (const id of pages.keys()) if (id !== current && id !== current + 1) pages.delete(id);
      load(current);
      if (frame % PAGE > PAGE - 100) load(current + 1);
    },
    apply(frame: number, row: number, limbs: ArmPose[], fallback: number) {
      const page = pages.get(current);
      const i = Math.floor(frame % PAGE) * ROWS + row;
      const a = page?.offsets[i],
        b = page?.offsets[i + ROWS];
      if (!page || !a || !b) {
        for (const limb of limbs) limb.weight = 0;
        return fallback;
      }
      const { data, offsets } = page;
      const t = frame % 1;
      const weight = Math.min(offsets[i - ROWS] ? 1 : t, offsets[i + 2 * ROWS] ? 1 : 1 - t);
      const mix = (k: number) => data.getInt8(a + k) * (1 - t) + data.getInt8(b + k) * t;
      for (let j = 0; j < 4; j++) {
        const limb = limbs[j]!;
        limb.weight = weight;
        for (let k = 0; k < 3; k++) {
          limb.upper[k] = mix(2 + 6 * j + k);
          limb.lower[k] = mix(5 + 6 * j + k);
        }
      }
      const from = data.getInt16(a, true) / 10000;
      const arc = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));
      return (
        fallback + weight * arc(from + t * arc(data.getInt16(b, true) / 10000 - from) - fallback)
      );
    },
  };
}
