// The look of the player: one choice per lane, kept in the browser, with the looks saved by older
// versions of the game brought over. No Babylon imports.
import { APPEARANCE_PANTS, APPEARANCE_SHIRTS, APPEARANCE_SKINS } from './appearance-palette';
import { savedAge } from './character-age';
import { PATTERN } from './crowd-pattern';
import {
  HAIR_TONES,
  HAT_TONES,
  PLAYER_BODIES,
  PLAYER_BODY_KEYS,
  PRINTS,
  WARDROBE_LANES,
  type WardrobeLane,
  type PlayerBody,
} from './player-wardrobe';
import {
  ART_SLOTS,
  BLANK_ART,
  garmentColor,
  hasArt,
  normalizeArt,
  type ArtSlot,
  type GarmentArt,
} from './wardrobe-art';

export interface PlayerLook {
  body: PlayerBody;
  /** Local character setting, never sent with a multiplayer appearance. */
  age?: number;
  top: string;
  bottom: string;
  shoes: string;
  hair: string;
  hat: string;
  glasses: string;
  back: string;
  outer: string;
  gloves: string;
  neck: string;
  mask: string;
  bag: string;
  /** Independent civilian garment dyes and artwork; omitted when the default is used. */
  dyes?: Partial<Record<WardrobeLane, string>>;
  trims?: Partial<Record<WardrobeLane, string>>;
  shoeSole?: string;
  shoeLaces?: string;
  glassOpacity?: number;
  art?: Partial<Record<ArtSlot, GarmentArt>>;
  /** Indices of the palettes. */
  shirt: number;
  pants: number;
  skin: number;
  hairTone: number;
  hatTone: number;
  print: number;
}

export const DEFAULT_LOOK: PlayerLook = {
  body: 'youth',
  top: 'hoodie',
  bottom: 'jeans',
  shoes: 'sneakers',
  hair: 'messy',
  hat: 'none',
  glasses: 'none',
  back: 'backpack',
  outer: 'none',
  gloves: 'none',
  neck: 'none',
  mask: 'none',
  bag: 'none',
  shirt: 0,
  pants: 0,
  skin: 0,
  hairTone: 0,
  hatTone: 0,
  print: 0,
};

/** Hair styles of older saves by their number; the fourth one was a cap. */
const OLD_HAIRS = ['sidepart', 'spiky', 'long', 'sidepart', 'none'];
const OLD_CAP = 3;

/** Friends protocol keeps look values scalar. Old servers take the same base choices as before. */
export function lookForRoom(look: PlayerLook, full = false): Record<string, string | number> {
  const {
    age: _age,
    dyes,
    trims,
    shoeSole,
    shoeLaces,
    glassOpacity,
    art,
    ...base
  } = normalizeLook(look);
  const colors = { dyes, trims, shoeSole, shoeLaces, glassOpacity };
  return {
    ...base,
    ...(full &&
      Object.values(colors).some(value => value !== undefined) && { dyes: JSON.stringify(colors) }),
    ...(full && art && { art: JSON.stringify(art) }),
  };
}

function lookDetail(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'string' && value.length <= 1800) {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Reads anything as a look: what is unknown, or what the body cannot wear, becomes the default. */
export function normalizeLook(value: unknown): PlayerLook {
  const saved = (value !== null && typeof value === 'object' ? value : {}) as Record<
    string,
    unknown
  >;
  const body = PLAYER_BODY_KEYS.find(key => key === saved.body) ?? DEFAULT_LOOK.body;
  const { items } = PLAYER_BODIES[body];
  const one = (lane: WardrobeLane): string => {
    const list = items[lane];
    if (lane === 'top' && saved.top === 'jacket') return 'tee';
    if (lane === 'outer' && saved.outer === undefined && saved.top === 'jacket') return 'jacket';
    const usual = DEFAULT_LOOK[lane] as string;
    return list.find(item => item === saved[lane]) ?? (list.includes(usual) ? usual : list[0]!);
  };
  const index = (size: number, lane: keyof PlayerLook): number => {
    const number = saved[lane];
    if (typeof number !== 'number' || !Number.isFinite(number)) return 0;
    return Math.min(size - 1, Math.max(0, Math.trunc(number)));
  };
  const look: PlayerLook = {
    body,
    ...savedAge(body, saved.age),
    top: one('top'),
    bottom: one('bottom'),
    shoes: one('shoes'),
    hair: one('hair'),
    hat: one('hat'),
    glasses: one('glasses'),
    back: one('back'),
    outer: one('outer'),
    gloves: one('gloves'),
    neck: one('neck'),
    mask: one('mask'),
    bag: one('bag'),
    shirt: index(APPEARANCE_SHIRTS.length, 'shirt'),
    pants: index(APPEARANCE_PANTS.length, 'pants'),
    skin: index(APPEARANCE_SKINS.length, 'skin'),
    hairTone: index(HAIR_TONES.length, 'hairTone'),
    hatTone: index(HAT_TONES.length, 'hatTone'),
    print: index(PRINTS.length, 'print'),
  };
  if (typeof saved.hair === 'number') {
    const style = Math.trunc(saved.hair);
    look.hair = OLD_HAIRS[style] ?? look.hair;
    if (style === OLD_CAP) look.hat = 'cap';
  }
  const colors = lookDetail(saved.dyes);
  // The room packs the dyes, trims and special material choices into one bounded field.
  const wireColors = typeof saved.dyes === 'string' ? colors : null;
  const slotsDyes = wireColors ? lookDetail(wireColors.dyes) : colors;
  const trimColors = lookDetail(wireColors?.trims ?? saved.trims);
  const fromSlots = (
    source: Record<string, unknown> | null,
  ): Partial<Record<WardrobeLane, string>> =>
    Object.fromEntries(
      WARDROBE_LANES.flatMap(lane => {
        const color = garmentColor(source?.[lane], '');
        return color ? [[lane, color]] : [];
      }),
    );
  const dyes = fromSlots(slotsDyes);
  const trims = fromSlots(trimColors);
  if (Object.keys(dyes).length > 0) look.dyes = dyes;
  if (Object.keys(trims).length > 0) look.trims = trims;
  const sole = garmentColor(wireColors?.shoeSole ?? saved.shoeSole, '');
  const laces = garmentColor(wireColors?.shoeLaces ?? saved.shoeLaces, '');
  const opacity = wireColors?.glassOpacity ?? saved.glassOpacity;
  if (sole) look.shoeSole = sole;
  if (laces) look.shoeLaces = laces;
  if (typeof opacity === 'number' && Number.isFinite(opacity))
    look.glassOpacity = Math.max(0, Math.min(100, Math.round(opacity)));
  const artwork = lookDetail(saved.art);
  if (artwork) {
    const source = artwork;
    const art = Object.fromEntries(
      ART_SLOTS.flatMap(slot => {
        const next = normalizeArt(source[slot], slot);
        return hasArt(next) ? [[slot, next]] : [];
      }),
    );
    if (Object.keys(art).length > 0) look.art = art;
  }
  return look;
}

const preset = (name: string, look: Partial<PlayerLook>) => ({
  name,
  look: normalizeLook({ ...DEFAULT_LOOK, ...look }),
});
const printed = (pattern: (typeof PRINTS)[number]): number => PRINTS.indexOf(pattern);

/** One-tap looks. */
export const LOOK_PRESETS: readonly { name: string; look: PlayerLook }[] = [
  preset('Щодня', {}),
  preset('Котик', {
    body: 'girl13', top: 'oversize', bottom: 'jeans', hair: 'long', hat: 'catears', back: 'catpack',
    shirt: 7, pants: 1, hairTone: 5, hatTone: 5, print: printed(PATTERN.cat),
  }),
  preset('Спорт', {
    top: 'tee', bottom: 'shorts', hair: 'crop', hat: 'headphones', back: 'none',
    shirt: 1, pants: 7, print: printed(PATTERN.bolt), hatTone: 5,
  }),
  preset('67', {
    body: 'boy', top: 'oversize', bottom: 'baggy', hair: 'curly', hat: 'none', back: 'none',
    shirt: 6, pants: 2, print: printed(PATTERN.sixSeven),
  }),
  preset('Вишиванка', {
    body: 'girl', top: 'shirt', bottom: 'skirt', shoes: 'flats', hair: 'pigtails', back: 'none',
    shirt: 8, pants: 1, hairTone: 3, print: printed(PATTERN.embroidery),
  }),
  preset('Стріт 67', {
    top: 'oversize', bottom: 'baggy', hat: 'beanie', bag: 'shopper', back: 'none',
    dyes: { top: '#3f8f6b', bottom: '#5a7aa8', hat: '#f0b83c', bag: '#e9dcc0' },
    art: { top: { ...BLANK_ART, front: '67' }, bag: { ...BLANK_ART, front: 'capy', ink: '#c98a55', trim: '#5b3a22' } },
  }),
  preset('Герой', {
    top: 'herosuit', bottom: 'leggings', shoes: 'boots', gloves: 'gauntlets', mask: 'domino', back: 'cape',
    dyes: { top: '#193f73', bottom: '#193f73', gloves: '#f0b83c', shoes: '#f0b83c', mask: '#f0b83c', back: '#f0b83c' },
    art: { top: { ...BLANK_ART, front: 'hero67', ink: '#f0b83c', trim: '#c33a2a' } },
  }),
  preset('Аніме-герой', {
    hair: 'spiky', top: 'tank', outer: 'haori', bottom: 'baggy', shoes: 'boots', neck: 'scarf', gloves: 'fingerless', back: 'none',
    dyes: { hair: '#e9e6ef', top: '#2b2b30', outer: '#8c2f2a', bottom: '#2b2b30', neck: '#c33a2a' },
    art: { outer: { ...BLANK_ART, pattern: 'waves', trim: '#e9e6df' } },
  }),
  preset('Геймер', {
    top: 'hoodie', bottom: 'sweatpants', hat: 'headphones', back: 'catpack',
    dyes: { top: '#7a4a8c', bottom: '#2b2b30', shoes: '#e0567a', back: '#e0567a' },
    art: { top: { ...BLANK_ART, front: 'afk' }, back: { ...BLANK_ART, front: 'gg' } },
  }),
  preset('Піксель', {
    body: 'man', top: 'combat_shirt', outer: 'field_jacket', bottom: 'cargo',
    shoes: 'boots', gloves: 'fingerless', hat: 'combat_helmet',
    dyes: { outer: '#7b6a4c', top: '#a39b6b', bottom: '#a39b6b', shoes: '#6b5a40', hat: '#6a7447' },
    art: { outer: { ...BLANK_ART, pattern: 'mm14', trim: '#4a4a36' }, bottom: { ...BLANK_ART, pattern: 'mm14', trim: '#4a4a36' } },
  }),
  preset('Пляж', {
    body: 'woman', top: 'swimsuit', bottom: 'none', shoes: 'none', hair: 'ponytail', hat: 'sunhat', back: 'none',
    dyes: { top: '#386eac', hat: '#e8d6ad' },
  }),
]; // prettier-ignore

export function randomLook(random: () => number = Math.random): PlayerLook {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const index = (list: readonly unknown[]): number => Math.floor(random() * list.length);
  const body = pick(PLAYER_BODY_KEYS);
  const wardrobe = PLAYER_BODIES[body];
  return {
    body,
    top: pick(wardrobe.tops),
    bottom: pick<string>(wardrobe.bottoms),
    shoes: pick(wardrobe.shoes),
    hair: pick(wardrobe.hairs),
    hat: random() < 0.5 ? 'none' : pick(wardrobe.hats),
    glasses: random() < 0.7 ? 'none' : pick(wardrobe.items.glasses),
    back: pick(wardrobe.items.back),
    outer: random() < 0.65 ? 'none' : pick(wardrobe.items.outer),
    gloves: random() < 0.8 ? 'none' : pick(wardrobe.items.gloves),
    neck: random() < 0.65 ? 'none' : pick(wardrobe.items.neck),
    mask: random() < 0.85 ? 'none' : pick(wardrobe.items.mask),
    bag: random() < 0.75 ? 'none' : pick(wardrobe.items.bag),
    shirt: index(APPEARANCE_SHIRTS),
    pants: index(APPEARANCE_PANTS),
    skin: index(APPEARANCE_SKINS),
    hairTone: index(HAIR_TONES),
    hatTone: index(HAT_TONES),
    print: index(PRINTS),
  };
}

const STORAGE_KEY = 'bell-appearance';
type LookStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function loadLook(storage?: LookStorage | null): PlayerLook {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    return saved ? normalizeLook(JSON.parse(saved)) : { ...DEFAULT_LOOK };
  } catch {
    return { ...DEFAULT_LOOK };
  }
}

/** Private browsing without storage still plays, it only forgets the look. */
export function saveLook(look: PlayerLook, storage?: LookStorage | null): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(normalizeLook(look)));
  } catch {
    // Nothing to do: the look lives until the page is closed.
  }
}
