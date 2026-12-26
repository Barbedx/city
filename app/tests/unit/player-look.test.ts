// The look of the player: saved looks of every age, presets, and parts that are really in the files.
import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd } from '../../src/render/avatars/crowd-data';
import {
  REGION,
  WARDROBE_PALETTE_SLOTS,
  VERTEX_WORDS,
} from '../../src/render/avatars/crowd-format';
import { VERTEX_BITS } from '../../src/render/avatars/crowd-material';
import {
  DEFAULT_LOOK,
  loadLook,
  LOOK_PRESETS,
  normalizeLook,
  lookForRoom,
  randomLook,
  saveLook,
  type PlayerLook,
} from '../../src/render/avatars/player-look';
import { outfitOf } from '../../src/render/avatars/player-outfit';
import {
  WARDROBE_LANES,
  PLAYER_BODIES,
  PLAYER_BODY_KEYS,
} from '../../src/render/avatars/player-wardrobe';

import { POLICE_PARTS } from '../../src/render/avatars/police-wardrobe';
import { BLANK_ART } from '../../src/render/avatars/wardrobe-art';
import { readToRoom, PROTOCOL_VERSION } from '../../src/net/protocol';
import { uniform } from '../../src/render/avatars/crowd-uniform';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';

const MAX_FILE_BYTES = 1_450_000;

describe('saved looks', () => {
  test('nothing and nonsense become the usual look', () => {
    for (const junk of [null, undefined, 7, 'x', [], {}, { body: 'giant', shirt: 'red' }])
      expect(normalizeLook(junk)).toEqual(DEFAULT_LOOK);
  });
  test('looks of older versions keep their colours and hair', () => {
    const look = normalizeLook({ shirt: 3, pants: 2, skin: 4, hair: 2 });
    expect(look).toMatchObject({ body: 'youth', shirt: 3, pants: 2, skin: 4, hair: 'long' });
    expect(normalizeLook({ shirt: 0, pants: 0, skin: 0, hair: 3 }).hat).toBe('cap');
  });
  test('numbers are brought into range and clothes to what the body can wear', () => {
    const look = normalizeLook({ body: 'youth', bottom: 'skirt', shirt: 999, skin: -4 });
    expect(PLAYER_BODIES.youth.bottoms).toContain(look.bottom as 'jeans');
    expect(look.shirt).toBeLessThan(100);
    expect(look.skin).toBe(0);
  });
  test('survive a reload, and a browser that forbids storage', () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    const look = LOOK_PRESETS[1]!.look;
    saveLook(look, storage);
    expect(loadLook(storage)).toEqual(look);
    kept.set('bell-appearance', '{broken');
    expect(loadLook(storage)).toEqual(DEFAULT_LOOK);
    const refuse = () => {
      throw new Error('denied');
    };
    expect(() => saveLook(look, { getItem: refuse, setItem: refuse })).not.toThrow();
    expect(loadLook({ getItem: refuse, setItem: refuse })).toEqual(DEFAULT_LOOK);
  });
  test('presets and random looks need no repair', () => {
    expect(new Set(LOOK_PRESETS.map(p => JSON.stringify(p.look))).size).toBe(LOOK_PRESETS.length);
    for (const { look } of LOOK_PRESETS) expect(normalizeLook(look)).toEqual(look);
    for (let i = 0; i < 200; i++) {
      const look = randomLook();
      expect(normalizeLook(look)).toEqual(look);
    }
  });
});

describe.each(PLAYER_BODY_KEYS)('body %s', body => {
  const { hairs, hats, heightM, items, adult } = PLAYER_BODIES[body];

  test('has every part the editor offers, in a file a phone can load', async () => {
    const path = resolve(import.meta.dir, `../../public/people/player/${body}.bin`);
    const file = await Bun.file(path).bytes();
    expect(file.length).toBeLessThan(MAX_FILE_BYTES);
    const data = await parseCrowd(file, MeshoptDecoder);
    expect(data.vertices.length / VERTEX_WORDS).toBeLessThan(1 << VERTEX_BITS);
    const shape = data.manifest.shapes[0]!;
    expect(shape.heightM).toBeCloseTo(heightM, 2);
    const base = normalizeLook({ ...DEFAULT_LOOK, body });
    const looks: PlayerLook[] = [
      ...WARDROBE_LANES.flatMap(lane => items[lane].map(item => ({ ...base, [lane]: item }))),
      ...hairs.flatMap(hair => hats.map(hat => ({ ...base, hair, hat }))),
      ...items.outer
        .filter(outer => outer !== 'none')
        .map(outer => ({
          ...base,
          outer,
          neck: 'scarf',
          bag: 'shopper',
          gloves: 'gauntlets',
        })),
    ];
    expect(items.outer).not.toContain('vest');
    const issued = outfitOf(base, 'police').parts;
    const privateParts = Object.values(POLICE_PARTS);
    expect(issued.filter(part => privateParts.some(id => id === part))).toEqual(
      adult ? privateParts : [],
    );
    if (adult) {
      for (const part of privateParts) expect(shape.parts[part]).toBeDefined();
      for (const look of [
        ...items.top.map(top => ({ ...base, top, outer: 'haori' })),
        ...items.bottom.map(bottom => ({
          ...base,
          top: body === 'woman' ? 'croptop' : 'none',
          bottom,
        })),
      ])
        looks.push(look);
    }
    for (const look of looks) {
      const { parts, palette } = outfitOf(look);
      expect(parts.filter(part => !shape.parts[part])).toEqual([]);
      expect(palette).toHaveLength(WARDROBE_PALETTE_SLOTS);
      expect(palette.every(c => Number.isInteger(c) && c >= 0 && c <= 0xffffff)).toBe(true);
    }
  });
});

test('legacy jackets keep a civilian jacket and service clothing stays out of saved looks', () => {
  expect(normalizeLook({ top: 'jacket' })).toMatchObject({ top: 'tee', outer: 'jacket' });
  const forged = normalizeLook({
    body: 'man',
    top: POLICE_PARTS.top,
    hat: POLICE_PARTS.hat,
    outer: 'vest',
    uniform: 'police',
    art: { outer: { frontText: 'П О Л І Ц І Я', backText: 'POLICE' } },
  });
  expect(outfitOf(forged).parts.some(id => id.startsWith('police-'))).toBe(false);
  expect(forged.art).toBeUndefined();
  expect(forged).not.toHaveProperty('uniform');
});

test('the friends protocol preserves dyes and civilian artwork when the room supports it', () => {
  const look = normalizeLook({
    ...DEFAULT_LOOK,
    outer: 'haori',
    dyes: { outer: '#00ccff' },
    trims: { outer: '#ffff00' },
    glassOpacity: 37,
    art: { outer: { ...BLANK_ART, frontText: 'Добрий день', back: 'comet', pattern: 'waves' } },
  });
  const hello = (full: boolean) =>
    readToRoom(
      JSON.stringify({
        t: 'hello',
        v: PROTOCOL_VERSION,
        nick: 'Гравець',
        map: 'map-1',
        look: lookForRoom(look, full),
      }),
    );
  const full = hello(true);
  expect(full?.t).toBe('hello');
  if (full?.t === 'hello') expect(normalizeLook(full.look)).toEqual(look);
  const legacy = hello(false);
  expect(legacy?.t).toBe('hello');
  if (legacy?.t === 'hello') expect(normalizeLook(legacy.look)).toMatchObject({ outer: 'haori' });
  expect(lookForRoom(look)).not.toHaveProperty('art');
});

test('every adult NPC shape used by officers has the same service outfit at all LODs', async () => {
  const file = await Bun.file(
    resolve(import.meta.dir, '../../public/people/crowd/crowd.bin'),
  ).bytes();
  const { manifest } = await parseCrowd(file, MeshoptDecoder);
  for (const variant of PEOPLE_VARIANTS.filter(
    ({ category }) => category === 'man' || category === 'woman',
  )) {
    const shape = manifest.shapes.find(entry => entry.key === variant.shape)!;
    const officer = uniform(
      { variant, id: variant.id, look: 'a', habit: 'plain', running: false, evening: false },
      shape,
    );
    for (const part of Object.values(POLICE_PARTS)) {
      expect(officer.parts).toContain(part);
      expect(shape.parts[part]).toHaveLength(3);
    }
    expect(
      uniform(
        { variant, id: variant.id, look: 'a', habit: 'plain', running: false, evening: false },
        shape,
        true,
      ).parts.some(part => part.startsWith('police-')),
    ).toBe(false);
  }
});

test('frame dye, lens tint and lens opacity stay independent through saves and room looks', () => {
  const look = normalizeLook({
    ...DEFAULT_LOOK,
    glasses: 'round',
    dyes: { glasses: '#af2244' },
    trims: { glasses: '#328bd2' },
    glassOpacity: 36,
  });
  const parsed = normalizeLook(lookForRoom(look, true));
  const { palette } = outfitOf(parsed);
  expect(palette[REGION.glasses]).toBe(0xaf2244);
  expect(palette[REGION.glassesLens]).toBe(0x328bd2);
  expect(palette[REGION.glassesOpacity]).toBe(92 << 16);
  const changed = outfitOf(normalizeLook({ ...parsed, dyes: { glasses: '#221144' } }));
  expect(changed.palette[REGION.glassesLens]).toBe(palette[REGION.glassesLens]);
  expect(changed.palette[REGION.glassesOpacity]).toBe(palette[REGION.glassesOpacity]);
});
