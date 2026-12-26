// Civilian choices from the pinned Humans wardrobe, independent of the renderer and game uniforms.
import catalog from './humans-wardrobe.json';
import { PATTERN } from './crowd-pattern';

export const WARDROBE_LANES = [
  'top',
  'outer',
  'bottom',
  'shoes',
  'hair',
  'hat',
  'glasses',
  'back',
  'gloves',
  'neck',
  'mask',
  'bag',
] as const;
export type WardrobeLane = (typeof WARDROBE_LANES)[number];
type Human = keyof typeof catalog.characters;
type Items = Record<WardrobeLane, readonly string[]>;
const OPTIONAL = new Set<WardrobeLane>([
  'outer',
  'shoes',
  'hair',
  'hat',
  'glasses',
  'back',
  'gloves',
  'neck',
  'mask',
  'bag',
]);

export const ITEM_NAMES: Readonly<Record<string, string>> = catalog.labels;
export const LOOSE_HATS = new Set([...catalog.characters.man.looseHats, 'none']);
export const SHORT_TOPS = new Set(catalog.characters.woman.shortTops);
export const ONE_PIECE_TOPS = new Set(catalog.characters.woman.onePiece);
export const CIVILIAN_GLOVES_HIDE_HANDS = new Set(['gloves', 'gauntlets']);

export function wardrobePart(slot: WardrobeLane, item: string): string {
  if (slot === 'shoes' && item === 'shoes') return 'loafers';
  if (slot === 'bottom' && item === 'bikini') return 'bottom-bikini';
  return ['outer', 'glasses', 'gloves', 'neck', 'mask', 'bag'].includes(slot)
    ? `${slot}-${item}`
    : item;
}

function clothes(human: Human, heightM: number, adult = false, young = false) {
  const source: Items = catalog.characters[human].items;
  const ageLimit: Items = catalog.characters[human === 'woman' ? 'girl' : 'boy'].items;
  const list = (slot: WardrobeLane): string[] => {
    const allowNone = OPTIONAL.has(slot) || (adult && (slot === 'top' || slot === 'bottom'));
    const items = young
      ? source[slot].filter(
          item =>
            ageLimit[slot].includes(item) ||
            (human === 'man' && slot === 'bottom' && item === 'cargo'),
        )
      : source[slot];
    return [
      ...(allowNone ? ['none'] : []),
      ...items
        .filter(item => !(slot === 'outer' && item === 'vest'))
        .map(item => (slot === 'shoes' && item === 'shoes' ? 'loafers' : item)),
    ];
  };
  const items: Items = {
    top: list('top'),
    outer: list('outer'),
    bottom: list('bottom'),
    shoes: list('shoes'),
    hair: list('hair'),
    hat: list('hat'),
    glasses: list('glasses'),
    back: list('back'),
    gloves: list('gloves'),
    neck: list('neck'),
    mask: list('mask'),
    bag: list('bag'),
  };
  return {
    heightM,
    adult,
    items,
    tops: items.top,
    bottoms: items.bottom,
    shoes: items.shoes,
    hairs: items.hair,
    hats: items.hat,
  };
}

export const PLAYER_BODIES = {
  youth: clothes('man', 1.66, false, true),
  girl13: clothes('woman', 1.6, false, true),
  boy: clothes('boy', 1.3),
  girl: clothes('girl', 1.3),
  man: clothes('man', 1.8, true),
  woman: clothes('woman', 1.68, true),
} as const;
export type PlayerBody = keyof typeof PLAYER_BODIES;
export const PLAYER_BODY_KEYS = Object.keys(PLAYER_BODIES) as PlayerBody[];

/** The bodies of small children never fight and never pull anybody out of a car. */
export const playsRough = (body: PlayerBody): boolean => body !== 'boy' && body !== 'girl';

export const HAIR_TONES = [
  '#4a2f1e', '#1c1714', '#8a5a2e', '#c79a55', '#e3c98f', '#8d3f20', '#d65a92', '#3f7fc4', '#8a8884',
] as const; // prettier-ignore
export const HAT_TONES = [
  '#d9473f', '#2f4a73', '#f2c545', '#4b7f58', '#efe3c4', '#23262d', '#e48fb0', '#8a63c2',
] as const; // prettier-ignore
export const GLASSES = PLAYER_BODIES.youth.items.glasses;
export const BACKS = PLAYER_BODIES.youth.items.back;
/** What is drawn on the chest of tops without buttons. */
export const PRINTS = [
  PATTERN.plain,
  PATTERN.star,
  PATTERN.heart,
  PATTERN.bolt,
  PATTERN.cat,
  PATTERN.smile,
  PATTERN.sixSeven,
  PATTERN.stripes,
  PATTERN.embroidery,
] as const;
