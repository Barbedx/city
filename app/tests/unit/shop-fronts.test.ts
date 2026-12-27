import { expect, test } from 'bun:test';
import { classifyMaterial } from '../../src/render/layer-families';
import { LOOK_KIND, SURFACE_TRAIT } from '../../src/render/city/look-kinds';
import { lookFloats, type LookSources } from '../../src/render/city/look-table';
import { bucketOf } from '../../src/render/city/page-classify';
import { BUCKET, type PageLook } from '../../src/render/city/page-format';
import type { SourcePart } from '../../src/render/city/page-source';
import { dressWalls } from '../../src/render/city/shop-fronts';
import {
  DISPLAY_ROW,
  ENTRY_ROW,
  ROOM_TRAIT_BASE,
  SHOP_COLUMN,
  SHOP_SHEET,
  SIGN_COUNT,
  signUv,
} from '../../src/render/city/shop-sheet';

const BOUNDS = [-8, -8, 8, 8] as const;
const looks = (): PageLook[] =>
  ['shop_sign', 'awning_blue', 'landmark_glass'].map(name => ({
    name,
    colour: [0.9, 0.9, 0.8, 1],
    rough: 0.7,
    metal: 0,
    glow: [0, 0, 0],
    image: null,
  }));

function plane(
  look: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  normal = -1,
): SourcePart {
  const { name } = looks()[look]!;
  return {
    node: 'static/test',
    material: name,
    look,
    positions: Float32Array.from([
      x - w / 2,
      y,
      z,
      x + w / 2,
      y,
      z,
      x + w / 2,
      y + h,
      z,
      x - w / 2,
      y + h,
      z,
    ]),
    normals: Float32Array.from([0, 0, normal, 0, 0, normal, 0, 0, normal, 0, 0, normal]),
    indices: Uint16Array.from([0, 1, 2, 0, 2, 3]),
    uv: null,
    ambient: null,
  };
}

function fixture(normal = -1, facing = 1) {
  const board = plane(0, 0, 3.35, 0.14 * facing, 3, 0.5, normal);
  const lip = plane(1, 0, 3, 0.575 * facing, 4.5, 0.15, normal);
  const door = plane(2, 1, 0.15, 0.125 * facing, 1.14, 2.6, normal);
  const display = plane(2, -1, 0.97, 0.125 * facing, 1.96, 1.94, normal);
  const home = plane(2, -4, 0.97, 0.125 * facing, 1.96, 1.94, normal);
  return { board, lip, door, display, home, parts: [board, lip, door, display, home] };
}

const sheet = (parts: SourcePart[], paints: PageLook[]) =>
  parts.find(p => paints[p.look]!.image === SHOP_SHEET);

test('the street side sets the reading direction regardless of exported normals', () => {
  for (const normal of [1, -1])
    for (const facing of [1, -1]) {
      const paints = looks(),
        f = fixture(normal, facing);
      const walls = dressWalls(f.parts, paints, BOUNDS);
      const sign = sheet(walls, paints)!;
      expect(sign.indices.length).toBe(6);
      expect(
        walls.filter(p => p.material === 'shop_sign').reduce((n, p) => n + p.indices.length, 0),
      ).toBe(6);
      const uv = sign.uv!;
      expect(Math.sign(uv[2]! - uv[0]!)).toBe(facing);
      expect(uv[1]!).toBeGreaterThan(uv[5]!);
      expect([...uv].every(v => v > 0 && v < 1)).toBe(true);
      expect(paints.filter(l => l.image === SHOP_SHEET)).toHaveLength(1);
    }
});

test('one matching shop shares a room and light through both panes, leaving similar homes alone', () => {
  const f = fixture(),
    paints = looks();
  const inputs = [f.lip, f.door, f.display, f.home, f.board];
  const walls = dressWalls(inputs, paints, BOUNDS);
  const [door, display, home] = walls.slice(1, 4).map(p => p.uv!);
  expect(Math.floor(door![1]!)).toBe(ENTRY_ROW);
  expect(Math.floor(display![1]!)).toBe(DISPLAY_ROW);
  expect(Math.floor(home![1]!)).toBe(0);
  const order = Math.floor(display![0]!) - SHOP_COLUMN;
  expect(Math.floor(door![0]!) - SHOP_COLUMN).toBe(order + 1);
  const [left, bottom] = signUv(order / 2, 0, 1);
  expect(sheet(walls, paints)!.uv![0]!).toBeCloseTo(left, 5);
  expect(sheet(walls, paints)!.uv![1]!).toBeCloseTo(bottom, 5);
  expect(paints[2]!.shopRooms).toBe(true);
});

test('all 16 sign designs have a gutter and occupy different cells', () => {
  const keys = new Set<string>();
  for (let i = 0; i < SIGN_COUNT; i++) {
    const [x, y] = signUv(i, 0, 0),
      [right, bottom] = signUv(i, 1, 1);
    expect(x).toBeGreaterThan(0);
    expect(y).toBeGreaterThan(0);
    expect(right).toBeLessThan(1);
    expect(bottom).toBeLessThan(1);
    expect(x).toBeLessThan(right);
    expect(y).toBeLessThan(bottom);
    const k = (u: number, v: number) => [Math.floor(u * 2), Math.floor(v * 8)].join('/');
    expect(k(x, y)).toBe(k(right, bottom));
    keys.add(k(x, y));
  }
  expect(keys.size).toBe(16);
});

test('author pictures, missing canopies and other dimensions keep the original map material', () => {
  for (const kind of ['painted', 'uv', 'short', 'far', 'half', 'no-canopy']) {
    const f = fixture(),
      paints = looks();
    if (kind === 'painted') paints[0]!.image = 'atlases/custom.webp';
    if (kind === 'uv') f.board.uv = new Float32Array(8);
    if (kind === 'short') f.parts[0] = plane(0, 0, 3.35, 0.14, 1.1, 0.5);
    if (kind === 'far') f.parts[1] = plane(1, 2, 3, 0.575, 4.5, 0.15);
    if (kind === 'half') f.board.indices = f.board.indices.slice(0, 3);
    if (kind === 'no-canopy') f.parts.splice(1, 1);
    const walls = dressWalls(f.parts, paints, BOUNDS);
    expect(sheet(walls, paints)).toBeUndefined();
    expect(paints).toHaveLength(3);
    expect(paints[2]!.shopRooms).toBeUndefined();
    expect(walls[0]!.indices.length).toBe(kind === 'half' ? 3 : 6);
  }
});

test('two halves of one window get the same room at a tile edge, regardless of load order', () => {
  const ids = [
    [0, 1, 2],
    [0, 2, 3],
  ].map((indices, i) => {
    const part = plane(2, 0.2, 0.97, 3, 1.98, 2);
    part.indices = Uint16Array.from(indices);
    const paints = looks();
    const [window] = dressWalls([part], paints, i === 0 ? [0, -8, 8, 8] : [-8, -8, 0, 8]);
    expect(paints[2]!.shopRooms).toBe(true);
    return [...window!.uv!.slice(0, 2)].map(Math.floor);
  });
  expect(ids[0]).toEqual(ids[1]);
  expect(ids[0]![1]).toBe(DISPLAY_ROW);
  const orphan = plane(2, 0.2, 0.97, 3, 1.98, 2);
  orphan.indices = orphan.indices.slice(0, 3);
  const [inside] = dressWalls([orphan], looks(), BOUNDS);
  expect(inside!.uv![1]!).toBeGreaterThanOrEqual(0);
});

test('hardware is solid nearby detail and follows the right layer in the editor', () => {
  const paints = looks(),
    f = fixture();
  const walls = dressWalls(f.parts, paints, BOUNDS);
  const metal = walls.filter(p => p.material.endsWith('metal_trim'));
  expect(metal.map(p => classifyMaterial(p.material))).toEqual(['props', 'buildings']);
  expect(metal.reduce((n, p) => n + p.indices.length / 3, 0)).toBeLessThan(90);
  for (const part of metal) {
    expect(bucketOf(part.material)).toBe(BUCKET.detail);
    expect(part.indices.every(i => i < part.positions.length / 3)).toBe(true);
    expect(part.positions.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < part.normals.length; i += 3)
      expect(Math.hypot(...part.normals.subarray(i, i + 3))).toBeCloseTo(1, 5);
  }
});

test('the client reserves a picture only for marked glass and only when rooms are drawn', () => {
  const sources: LookSources = {
    surface: () => ({ layer: 5, rough: 0.75, sizeM: 1, mean: [0.1, 0.1, 0.1] }),
    picture: () => 3,
  };
  const paints = looks(),
    glass = paints[2]!;
  const plain = lookFloats(glass, sources);
  let asked = 0;
  const full = {
    ...sources,
    shopRooms: () => {
      asked++;
      return 13;
    },
  };
  expect(lookFloats(glass, full)).toEqual(plain);
  const signs = sheet(dressWalls(fixture().parts, paints, BOUNDS), paints)!;
  const board = lookFloats(paints[signs.look]!, full);
  expect([board[3], board[6], board[11]]).toEqual([3, LOOK_KIND.picture, 2 * SURFACE_TRAIT.shop]);
  expect(lookFloats(glass, sources)).toEqual(plain);
  expect(asked).toBe(0);
  const detailed = lookFloats(glass, full);
  expect(detailed.slice(0, -1)).toEqual(plain.slice(0, -1));
  expect(detailed[11]).toBe((ROOM_TRAIT_BASE + 13) * 2);
  expect(asked).toBe(1);
});
