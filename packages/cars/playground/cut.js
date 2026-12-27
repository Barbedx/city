import * as T from 'three';

// Clip the actual surface, including triangles crossing a panel seam. Both
// pieces reuse the same intersection and interpolated UV, tint and normal.
export function splitShell(geometry, parts) {
  const fields = Object.entries(geometry.attributes);
  const { position } = geometry.attributes;
  const vertices = Array.from({ length: position.count }, (_, i) => {
    const row = [position.getX(i), position.getY(i), position.getZ(i)];
    for (const [name, a] of fields)
      if (name !== 'position') for (let j = 0; j < a.itemSize; j++) row.push(a.getComponent(i, j));
    return row;
  });
  const faces = Array.from({ length: parts.length + 1 }, () => []);
  function cut(poly, index) {
    if (index === parts.length) {
      faces[index].push(poly);
      return;
    }
    const { planes } = parts[index];
    // Reject misses before splitting, so distant cuts cannot fragment the body.
    for (const plane of planes)
      if (poly.every(v => plane(v[0], v[1], v[2]) < 0)) return cut(poly, index + 1);
    for (const plane of planes) {
      let prev = poly.at(-1),
        a = plane(prev[0], prev[1], prev[2]);
      const inside = [],
        outside = [];
      for (const v of poly) {
        const b = plane(v[0], v[1], v[2]);
        if (a < 0 !== b < 0) {
          const t = a / (a - b),
            p = prev.map((x, i) => x + t * (v[i] - x));
          inside.push(p);
          outside.push(p);
        }
        (b < 0 ? outside : inside).push(v);
        prev = v;
        a = b;
      }
      if (outside.length >= 3) cut(outside, index + 1);
      if (inside.length < 3) return;
      poly = inside;
    }
    faces[index].push(poly);
  }
  const ix = geometry.index.array;
  for (let i = 0; i < ix.length; i += 3)
    cut([vertices[ix[i]], vertices[ix[i + 1]], vertices[ix[i + 2]]], 0);
  return faces.map(polygons => {
    const ids = new Map(),
      indices = [];
    for (const polygon of polygons) {
      const keys = polygon.map(v => {
        if (!ids.has(v)) ids.set(v, ids.size);
        return ids.get(v);
      });
      for (let i = 2; i < keys.length; i++) indices.push(keys[0], keys[i - 1], keys[i]);
    }
    const result = new T.BufferGeometry();
    let offset = 0;
    for (const [name, a] of [
      ['position', position],
      ...fields.filter(([name]) => name !== 'position'),
    ]) {
      const values = new Float32Array(ids.size * a.itemSize);
      for (const [v, i] of ids)
        for (let k = 0; k < a.itemSize; k++) values[i * a.itemSize + k] = v[offset + k];
      result.setAttribute(name, new T.BufferAttribute(values, a.itemSize));
      offset += a.itemSize;
    }
    result.setIndex(indices);
    return result;
  });
}
