import { partClassByte } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';

// The 2104 shell closes the whole greenhouse with a horizontal panel at the
// belt line. Its fixed binnacle and steering assembly float above that panel. Keep
// both on distant models, where they contribute to the shade behind the glass.
export function clearWagonCabin(body: CarGeometryData): CarGeometryData {
  const { indices, positions: p, colours } = body;
  const inside = new Uint8Array(p.length / 3);
  const sheet = partClassByte('body');
  for (let i = 0; i < inside.length; i++) {
    if (colours[4 * i + 3] !== sheet) continue;
    const x = p[3 * i]!,
      y = p[3 * i + 1]!,
      z = p[3 * i + 2]!;
    if (Math.abs(x) < 0.788 && y > 1.037 && y < 1.044 && z > -0.963 && z < 1.945) inside[i] = 1;
    if (x > -0.646 && x < -0.18 && y > 1.016 && y < 1.235 && z > -0.76 && z < -0.587) inside[i] = 2;
    if (Math.abs(x) < 0.647 && y > 0.945 && y < 1.185 && z > -1.033 && z < -0.769) inside[i] = 3;
  }
  const clean = new Uint32Array(indices.length);
  let count = 0,
    shelf = 0,
    wheel = 0,
    dash = 0;
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k]!,
      b = indices[k + 1]!,
      c = indices[k + 2]!;
    const part = inside[a];
    const binnacle = part === 3 && Math.max(p[a * 3 + 2]!, p[b * 3 + 2]!, p[c * 3 + 2]!) >= -0.84;
    if (part && (part !== 3 || binnacle) && inside[b] === part && inside[c] === part) {
      if (part === 1) shelf++;
      else if (part === 2) wheel++;
      else dash++;
    } else {
      clean[count++] = a;
      clean[count++] = b;
      clean[count++] = c;
    }
  }
  // Recognise the coarse, full and smoothed meshes. Never cut into a newer shell.
  if (!(
    (shelf === 7 && wheel === 13 && dash === 24) ||
    (shelf === 14 && ((wheel === 104 && dash === 51) || (wheel === 120 && dash === 55)))
  ))
    return body;
  return { ...body, indices: clean.subarray(0, count) };
}
