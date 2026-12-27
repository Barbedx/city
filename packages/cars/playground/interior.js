import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Simplified inserts for closed-shell models. Kept separate from catalog assets.
export function inserts({ w, half, d, belt, edge, nose, top, tail, lid, hatch, micro }, electric) {
  const group = new T.Group(),
    engine = new T.Group(),
    cargo = new T.Group();
  let parent = group;
  group.add(engine, cargo);
  const rubber = 0x16191e,
    cloth = 0x30353b,
    trim = 0x555e67,
    metal = 0x9fa7ad;
  const mats = new Map();
  function add(geometry, x, y, z, color) {
    if (!mats.has(color)) mats.set(color, new T.MeshStandardMaterial({ color, roughness: 0.68 }));
    const mesh = new T.Mesh(geometry, mats.get(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function block(x, y, z, width, height, length, color = cloth, r = 0) {
    return add(
      r
        ? new RoundedBoxGeometry(width, height, length, 2, r)
        : new T.BoxGeometry(width, height, length),
      x,
      y,
      z,
      color,
    );
  }
  const front = micro ? -0.69 : d.hinge,
    last = tail ?? half - 0.32;
  const floor = d.sill + 0.015;
  block(0, floor, (front + last) / 2, w * 1.72, 0.08, last - front, rubber);
  const seatZ = micro ? 0 : d.end - 0.33;
  for (const sign of [-1, 1]) {
    const x = sign * w * 0.46,
      size = w * 0.61;
    block(x, floor + 0.095, seatZ, size * 0.88, 0.18, 0.4, rubber);
    block(x, floor + 0.208, seatZ, size, 0.14, 0.49, cloth, 0.054);
    block(
      x,
      (belt + floor + 0.34) / 2,
      seatZ + 0.21,
      size,
      belt - floor - 0.06,
      0.15,
      cloth,
      0.065,
    ).rotation.x = 0.15;
    block(x, belt + 0.051, seatZ + 0.17, size * 0.69, 0.33, 0.054, trim, 0.023).rotation.x = 0.15;
    block(x, belt + 0.239, seatZ + 0.26, size * 0.61, 0.185, 0.135, cloth, 0.054);
  }
  if (last - seatZ > 1.14) {
    const rear = Math.min(last - 0.25, seatZ + 0.96);
    block(0, floor + 0.14, rear, w * 1.46, 0.26, 0.49, cloth, 0.055);
    block(
      0,
      (floor + belt) / 2 + 0.13,
      rear + 0.19,
      w * 1.48,
      belt - floor,
      0.18,
      cloth,
      0.06,
    ).rotation.x = 0.12;
    for (const sign of [-1, 1])
      block(sign * w * 0.45, belt + 0.17, rear + 0.24, 0.26, 0.19, 0.12, cloth, 0.04);
  }
  if (!micro) {
    block(0, belt - 0.17, front + 0.05, w * 1.64, 0.26, 0.31, rubber, 0.06);
    block(0, belt - 0.17, front + 0.21, w * 1.49, 0.026, 0.02, trim);
    block(0, floor + 0.14, front + 0.49, 0.23, 0.24, 0.69, cloth, 0.034);
    const sx = -w * 0.46;
    add(
      new T.TorusGeometry(0.157, 0.021, 8, 28),
      sx,
      belt - 0.082,
      front + 0.294,
      rubber,
    ).rotation.x = -0.42;
    block(sx, belt - 0.084, front + 0.29, 0.29, 0.04, 0.042, trim);
    block(sx, belt - 0.084, front + 0.29, 0.113, 0.092, 0.077, rubber, 0.024);
  }
  if (nose !== null) {
    parent = engine;
    const depth = edge + nose,
      z = nose - depth * 0.5;
    block(0, top - 0.32, z, w * 1.45, 0.15, depth, rubber);
    for (const side of [-1, 1]) {
      block(side * w * 0.647, top - 0.3, z, w * 0.14, 0.15, depth * 0.83, cloth, 0.027);
      block(side * w * 0.51, top - 0.217, z, w * 0.24, 0.12, depth * 0.43, trim, 0.032);
    }
    block(0, top - 0.197, z + 0.068, w * 0.73, 0.153, depth * 0.56, cloth, 0.04);
    for (let i = -2; i <= 2; i++)
      block(
        i * 0.076,
        top - 0.119,
        z + 0.086,
        0.029,
        0.014,
        depth * 0.32,
        electric ? 0xee7634 : trim,
      );
    block(-w * 0.49, top - 0.14, z + 0.02, 0.071, 0.032, 0.064, 0xf8b537, 0.015);
    block(w * 0.49, top - 0.134, z - 0.055, 0.074, 0.027, 0.07, 0x3763be, 0.012);
    if (!electric) block(0, top - 0.114, z - 0.083, 0.235, 0.018, 0.048, metal);
  }
  if (tail !== null) {
    parent = cargo;
    const bottom = hatch ? floor + 0.15 : lid - 0.445;
    const depth = half - tail - 0.125,
      z = tail + depth / 2;
    block(0, bottom, z, w * 1.51, 0.078, depth, rubber);
    for (const sign of [-1, 1])
      block(sign * w * 0.673, bottom + 0.137, z, w * 0.175, 0.29, depth, cloth, 0.03);
    block(0, bottom + 0.145, tail, w * 1.41, 0.32, 0.088, cloth);
    for (let i = -3; i <= 3; i++)
      block(i * w * 0.139, bottom + 0.043, z, 0.016, 0.008, depth * 0.82, cloth);
  }
  return { group, engine, cargo };
}
