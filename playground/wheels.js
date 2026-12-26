import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Visible wheel designs in the factory reference set. The Corolla uses the civilian
// reference for its wheels. The police Duster keeps the default where the fleet
// photos do not show the wheel face clearly enough to identify its pattern.
const designs = {
  jetta: { ratio: 0.68, count: 5, paired: true, width: 0.09, spread: 0.12 },
  inster: { ratio: 0.68, count: 4, width: 0.25, hub: 0.29, backing: 0x292c32 },
  enyaq: { ratio: 0.76, count: 5, paired: true, width: 0.14, spread: 0.21, backing: 0x323640 },
  jimny: { ratio: 0.56, count: 5, paired: true, width: 0.12, spread: 0.24, backing: 0x292d33 },
  microlino: { ratio: 0.64, count: 5, width: 0.15, hub: 0.35 },
  smart: { ratio: 0.62, count: 8, width: 0.19, hub: 0.58, color: 0x262b32 },
  'octavia-combi': { ratio: 0.71, count: 10, width: 0.10 },
  'passat-b3': { ratio: 0.61, count: 18, width: 0.082, hub: 0.58, color: 0xd2d2cf },
  'police-corolla': { ratio: 0.68, count: 5, paired: true, width: 0.12, spread: 0.15, backing: 0x373a40 },
};

// A wheel is shared by the left and right sides. The tyre profile, lip, brake and
// split spokes use the GLB's external wheel measurements. Local +Z faces out.
function wheel(radius, width, segments, design) {
  const half = width / 2;
  const rim = radius * (design?.ratio ?? 0.62);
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
  const hub = design?.hub ?? 0.24;
  const alloy = [
    turned([
      [rim, -half * 0.8],
      [rim, half * 0.95],
      [rim * 0.925, half * 0.95],
      [rim * 0.9, -half * 0.8],
    ]),
    disc(rim * hub, 0.028, half * 0.83),
  ];
  const count = design?.count ?? 5;
  const widthAtRim = design?.width ?? 0.10;
  const spread = design?.spread ?? 0.16;
  const backing = [];
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count;
    for (const sign of (design && !design.paired ? [0] : [-1, 1])) {
      const path = new T.Shape();
      const root = design?.paired ? sign * 0.061 : 0;
      const halfWidth = widthAtRim / 2;
      if (design) {
        path.moveTo((hub - 0.07) * rim, (root - halfWidth) * rim);
        path.lineTo(0.94 * rim, (sign * spread - halfWidth) * rim);
        path.lineTo(0.94 * rim, (sign * spread + halfWidth) * rim);
        path.lineTo((hub - 0.07) * rim, (root + halfWidth) * rim);
      } else {
        path.moveTo(0.13 * rim, 0);
        path.lineTo(0.94 * rim, sign * 0.21 * rim);
        path.lineTo(0.94 * rim, sign * 0.11 * rim);
        path.lineTo(0.18 * rim, -sign * 0.07 * rim);
      }
      const spoke = new T.ExtrudeGeometry(path, { depth: 0.012, bevelEnabled: false });
      alloy.push(spoke.translate(0, 0, half * 0.81).rotateZ(angle));
      if (design?.backing) {
        const carrier = new T.BoxGeometry(rim * (0.94 - hub), rim * (widthAtRim + 0.11), 0.012);
        backing.push(carrier.translate(rim * (0.94 + hub) / 2, 0, half * 0.66).rotateZ(angle));
      }
    }
  }
  if (backing.length) metal(backing, design.backing, 0.55, 0.38);
  metal(alloy, design?.color ?? 0xc0c6ce, 0.78, 0.28);
  metal([disc(rim * 0.123, 0.007, half * 0.83 + 0.015)], 0x222932, 0.46, 0.29);
  return group;
}

export function addWheels(root, spec, model) {
  const design = designs[model];
  for (const { x, z, radius, width } of Object.values(spec)) {
    const right = wheel(radius, width, design ? 36 : 26, design);
    right.rotation.y = Math.PI / 2;
    right.position.set(x, radius, z);
    const left = right.clone();
    left.position.x = -x;
    left.rotation.y = -Math.PI / 2;
    root.add(left, right);
  }
}
