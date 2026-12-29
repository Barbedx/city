import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createSurveyPalette } from '../../src/survey-materials';
import { checkFacades } from '../../tools/map-quality/facades';
import { sha } from '../../../scripts/releases';
import { expect, test } from 'bun:test';
import { dressWalls, facadeCodes, FACADE, SERVICE } from '../../src/survey-facades';
import { decodeSurveyArt } from '../../src/survey-art';

const wall = [0, 1, 0, 17, 2, 0, 0, 29, 0, 0, 29, 0, 17, 2, 0, 17, 29, 0];
const panel = (9 << 4) | 8 | 2;

test('a facade is not another set of physical triangles', () => {
  const bytes = new Uint16Array([FACADE, 0, 2, 0, panel, panel]).buffer;
  expect(facadeCodes([])).toBeUndefined();
  expect(facadeCodes([['facades', bytes]])).toEqual(new Uint16Array([panel, panel]));
  expect(decodeSurveyArt([['facades', bytes]]).size).toBe(0);
  expect(() => facadeCodes([['facades', bytes.slice(0, -2)]])).toThrow();
});

test('on a slope both triangles agree on the storeys, door and shared diagonal', () => {
  const groups = new Map([[7, [...wall, ...wall]]]);
  const uv = dressWalls(groups, new Uint16Array([panel, panel, 0, 0]))!;
  expect(groups.get(7)).toEqual(wall);
  expect(groups.get(FACADE)).toEqual(wall);
  expect(uv.slice(4, 6)).toEqual(uv.slice(6, 8));
  expect(uv.slice(2, 4)).toEqual(uv.slice(8, 10));
  expect(uv[5]).toBe(2 * 128 + 4 + 9);
  expect(uv[11]).toBe(uv[5]);
  expect(uv[2]! - uv[0]!).toBe(5);
  expect((uv[2]! + uv[0]!) / 2).toBe(256 + 128.5);
});

test('clipping a seam or an ambiguous wall retains the original rendering', () => {
  const groups = new Map([[7, wall]]);
  expect(dressWalls(groups, new Uint16Array(4))).toBeUndefined();
  expect(dressWalls(groups, new Uint16Array([panel, 0]))).toEqual([]);
  expect(groups.get(7)).toEqual(wall);
});

test('a six metre shop front keeps a complete display window beside its entrance', () => {
  const shop = wall.map(n => (n === 17 ? 6 : n === 29 ? 5 : n));
  const groups = new Map([[7, shop]]);
  const code = (1 << 4) | 8 | 7;
  const uv = dressWalls(groups, new Uint16Array([code, code]))!;
  expect([uv[0], uv[2]]).toEqual([256 + 127, 256 + 129]);
});

test('quality checks wall pairs against vertical faces only, including unused codes', () => {
  const faces = [0, 29, 0, 17, 29, 0, 17, 29, 17, ...wall];
  const check = (...codes: number[]) => {
    const data = new Uint16Array([FACADE, 0, codes.length, 0, ...codes]).buffer;
    checkFacades('1_1', sha(new Uint8Array(data)).slice(0, 16), data, faces);
  };
  check(panel, panel);
  const row = (SERVICE << 4) | 8 | 4;
  check(row, row);
  expect(() => check(row | 2, row | 2)).toThrow('service style');
  expect(() => check(62 << 4, 62 << 4)).toThrow('levels');
  expect(() => check(panel, 0)).toThrow('pair');
  expect(() => check(panel, panel, 0, 0)).toThrow('count');
  expect(() => check(8, 8)).toThrow('levels');
});

test('Babylon does not reuse the legacy window shader for atlas walls', () => {
  const engine = new NullEngine();
  try {
    const palette = createSurveyPalette(new Scene(engine));
    const pluginClass = (kind: number, name: string) =>
      palette.materials.subMaterials[palette.slot(kind)]!.pluginManager!.getPlugin(
        name,
      )!.getClassName();
    expect(pluginClass(7, 'SurveyFacade')).not.toBe(pluginClass(FACADE, 'SurveyAtlas'));
  } finally {
    engine.dispose();
  }
});

test('industrial bays fit tall walls without applying the six metre residential limit', () => {
  for (const height of [6.01, 7.27, 10]) {
    const hall = wall.map(n => (n === 29 ? height + 2 : n));
    const groups = new Map([[7, hall]]);
    const code = (SERVICE << 4) | 8 | 2;
    const uv = dressWalls(groups, new Uint16Array([code, code]))!;
    expect(groups.get(FACADE)).toEqual(hall);
    expect(uv[2]! - uv[0]!).toBe(3);
    expect(uv[5]).toBe(10 * 128 + 4 + Math.round(height / 5));
    expect(uv[11]).toBe(uv[5]);
  }
});

test('a garage row repeats gates only along the designated front', () => {
  const side = wall.map(n => (n === 29 ? 5 : n));
  const code = (SERVICE << 4) | 4;
  const groups = new Map([[7, [...side, ...side]]]);
  const uv = dressWalls(groups, new Uint16Array([code | 8, code | 8, code, code]))!;
  expect(uv[2]! - uv[0]!).toBe(5);
  expect(uv[0]! - uv[12]!).toBe(256);
  expect(uv[5]).toBe(12 * 128 + 5);
  expect(uv[17]).toBe(uv[5]);
});
