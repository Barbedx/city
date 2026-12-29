// bun app/tools/simready/build.ts WORK. Separate near and far GLBs, loaded only on demand.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier as opt } from 'meshoptimizer/simplifier';
import { areaNormal, dot, unit, type Triangle, type Vec3 } from '../cars/soup';
import { skyAccess } from '../cars/visibility';
import { silhouette } from './far';
import catalog from './catalog.json';

const dir = join(import.meta.dir, '../../public/assets/things/simready');
const work = process.argv[2];
if (!work) throw Error('Provide the working directory prepared by extract.py');
const io = new NodeIO();
const crease = Math.cos((40 * Math.PI) / 180);
const at = (data: Float32Array, i: number): Vec3 => [
  data[3 * i]!,
  data[3 * i + 1]!,
  data[3 * i + 2]!,
];

function read(file: string) {
  const data = readFileSync(file);
  const count = data.readUInt32LE(0);
  const raw = new Float32Array(data.buffer, data.byteOffset + 8, count * 6);
  const xyz = new Float32Array(count * 3);
  const rgb = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    xyz.set(raw.subarray(i * 6, i * 6 + 3), i * 3);
    rgb.set(raw.subarray(i * 6 + 3, i * 6 + 6), i * 3);
  }
  const faces = new Uint32Array(
    data.buffer,
    data.byteOffset + 8 + raw.byteLength,
    (data.byteLength - 8 - raw.byteLength) / 4,
  );
  return { xyz, rgb, faces, source: data.readUInt32LE(4) };
}

function surface({ xyz, rgb }: ReturnType<typeof silhouette>, faces: Uint32Array) {
  const triangles: Triangle[] = [];
  const colours: Vec3[] = [];
  const around = new Map<number, Vec3[]>();
  const ids: number[] = [];
  for (let i = 0; i < faces.length; i += 3) {
    const row = [faces[i]!, faces[i + 1]!, faces[i + 2]!];
    const corners = row.map(id => ({
      p: at(xyz, id),
      n: [0, 0, 0],
      uv: [0, 0],
    })) as Triangle['corners'];
    const triangle = { corners, material: 'paint', image: -1 };
    const normal = areaNormal(triangle);
    if (Math.hypot(...normal) < 1e-10) continue;
    const n = unit(normal);
    triangles.push(triangle);
    for (const id of row) {
      ids.push(id);
      colours.push(at(rgb, id));
      const list = around.get(id) ?? [];
      list.push(n);
      around.set(id, list);
    }
  }
  const points: Vec3[] = [],
    normals: Vec3[] = [],
    indices: number[] = [],
    paints: Vec3[] = [];
  const seen = new Map<string, number>();
  for (const t of triangles) {
    const face = unit(areaNormal(t));
    for (const { p } of t.corners) {
      const id = ids[indices.length]!;
      const sum: Vec3 = [0, 0, 0];
      for (const n of around.get(id)!)
        if (dot(n, face) > crease) for (let j = 0; j < 3; j++) sum[j]! += n[j]!;
      const normal = unit(sum);
      const key = `${id}/${normal}`;
      if (!seen.has(key)) {
        seen.set(key, points.length);
        points.push(p);
        normals.push(normal);
        paints.push(colours[indices.length]!);
      }
      indices.push(seen.get(key)!);
    }
  }
  const light = skyAccess(triangles, points, normals);
  const rgba = paints.flatMap((colour, i) => [
    ...colour.map(v => Math.round(255 * v ** 2.2 * (0.43 + 0.57 * light[i]!))),
    255,
  ]);
  return { points, normals, indices, rgba };
}

async function write(name: string, input: ReturnType<typeof read>, target: number) {
  const { xyz, rgb, faces } = input;
  const far = name.endsWith('_far');
  const proxy = far ? silhouette(name.slice(0, -4)) : null;
  const reduced =
    proxy?.faces ??
    opt.simplifyWithAttributes(faces, xyz, 3, rgb, 3, [0.015, 0.015, 0.015], null, target * 3, 1, [
      'Permissive',
      'Prune',
      'RegularizeLight',
    ])[0];
  const { points, normals, indices, rgba } = surface(proxy ?? input, reduced);
  if (!indices.length || indices.length > target * 3 || points.length > 65535)
    throw Error(`${name}: ${indices.length / 3} triangles`);
  const ground = Math.min(...points.map(p => p[1]));
  for (const p of points) p[1] -= ground;
  if (/^(snacks|coffee|fridge)(_|$)/.test(name)) {
    // Rotate appliance fronts from +X to -Z.
    for (const p of [...points, ...normals]) [p[0], p[2]] = [p[2], -p[0]];
  }
  const doc = new Document();
  const buffer = doc.createBuffer();
  const attribute = (
    array: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
    type: 'VEC3' | 'VEC4' | 'SCALAR',
  ) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array);
  const paint = doc
    .createMaterial('paint')
    .setMetallicFactor(0.08)
    .setRoughnessFactor(0.74)
    .setDoubleSided(true);
  const prim = doc
    .createPrimitive()
    .setMaterial(paint)
    .setAttribute('POSITION', attribute(new Float32Array(points.flat()), 'VEC3'))
    .setAttribute('NORMAL', attribute(new Float32Array(normals.flat()), 'VEC3'))
    .setAttribute('COLOR_0', attribute(new Uint8Array(rgba), 'VEC4').setNormalized(true))
    .setIndices(attribute(new Uint16Array(indices), 'SCALAR'));
  doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  doc.getRoot().getAsset().copyright =
    'NVIDIA SimReady Assets, CC BY 4.0; adapted for City. See CREDITS.txt';
  const glb = await io.writeBinary(doc);
  writeFileSync(join(dir, name + '.glb'), glb);
  return { triangles: indices.length / 3, bytes: glb.length };
}

await opt.ready;
mkdirSync(dir, { recursive: true });
const list = [];
for (const { name, near, far } of catalog.models) {
  const input = read(join(work, name + '.bin'));
  const result = {
    name,
    source: input.source,
    near: await write(name, input, near),
    far: await write(name + '_far', input, far),
  };
  list.push(result);
  console.log(JSON.stringify(result));
}
writeFileSync(join(dir, 'models.json'), JSON.stringify(list, null, 2) + '\n');
