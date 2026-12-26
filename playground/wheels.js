import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A wheel is shared by the left and right sides. The tyre profile, lip, brake and
// split spokes use the GLB's external wheel measurements. Local +Z faces out.
function wheel(radius, width, segments) {
  const half = width / 2;
  const rim = radius * 0.62;
  const group = new T.Group();
  function metal(parts, color, metalness, roughness) {
    const geometries = parts.map(g => (g.index ? g.toNonIndexed() : g));
    const mesh = new T.Mesh(
      mergeGeometries(geometries),
      new T.MeshStandardMaterial({ color, metalness, roughness }),
    );
    group.add(mesh);
  }
  function turned(points) {
    return new T.LatheGeometry(
      points.map(([r, d]) => new T.Vector2(r, d)),
      segments,
    ).rotateX(Math.PI / 2);
  }
  function disc(r, d, z) {
    return new T.CylinderGeometry(r, r, d, segments).rotateX(Math.PI / 2).translate(0, 0, z);
  }
  const tyre = turned([
    [rim, -half * 0.88],
    [radius * 0.89, -half],
    [radius * 0.96, -half * 0.9],
    [radius, -half * 0.7],
    [radius, half * 0.7],
    [radius * 0.96, half * 0.9],
    [radius * 0.89, half],
    [rim * 1.1, half],
    [rim, half * 0.91],
  ]);
  metal([tyre, disc(rim, 0.012, -half * 0.7)], 0x16171a, 0, 0.83);
  metal([disc(rim * 0.82, 0.012, half * 0.52)], 0x676c71, 0.72, 0.45);
  const alloy = [
    turned([
      [rim, -half * 0.8],
      [rim, half * 0.95],
      [rim * 0.925, half * 0.95],
      [rim * 0.9, -half * 0.8],
    ]),
    disc(rim * 0.24, 0.028, half * 0.83),
  ];
  for (let i = 0; i < 5; i++) {
    const angle = (i * Math.PI * 2) / 5;
    for (const sign of [-1, 1]) {
      const path = new T.Shape();
      path.moveTo(0.13 * rim, 0);
      path.lineTo(0.94 * rim, sign * 0.21 * rim);
      path.lineTo(0.94 * rim, sign * 0.11 * rim);
      path.lineTo(0.18 * rim, -sign * 0.07 * rim);
      const spoke = new T.ExtrudeGeometry(path, { depth: 0.012, bevelEnabled: false });
      alloy.push(spoke.translate(0, 0, half * 0.81).rotateZ(angle));
    }
  }
  metal(alloy, 0xc0c6ce, 0.78, 0.28);
  metal([disc(rim * 0.123, 0.007, half * 0.83 + 0.015)], 0x222932, 0.46, 0.29);
  return group;
}

export function addWheels(root, spec) {
  for (const { x, z, radius, width } of Object.values(spec)) {
    const right = wheel(radius, width, 26);
    right.rotation.y = Math.PI / 2;
    right.position.set(x, radius, z);
    const left = right.clone();
    left.position.x = -x;
    left.rotation.y = -Math.PI / 2;
    root.add(left, right);
  }
}
