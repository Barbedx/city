// Civilian artwork options. The ID lists match the drawing functions imported from Humans.
export const ART_SLOTS = ['top', 'outer', 'bottom', 'back', 'bag'] as const;
export type ArtSlot = (typeof ART_SLOTS)[number];
export const ART_PRINTS = [
  'none',
  '67',
  '404',
  'hero67',
  'comet',
  'npc',
  'afk',
  'gg',
  'cat',
  'capy',
  'ramen',
] as const;
export const ART_PATTERNS = [
  'none',
  'stripes',
  'checks',
  'dots',
  'stars',
  'hearts',
  'mm14',
  'waves',
  'camo',
] as const;
export interface GarmentArt {
  pattern: (typeof ART_PATTERNS)[number];
  front: (typeof ART_PRINTS)[number];
  back: (typeof ART_PRINTS)[number];
  frontText: string;
  backText: string;
  ink: string;
  trim: string;
}

export const BLANK_ART: GarmentArt = {
  pattern: 'none',
  front: 'none',
  back: 'none',
  frontText: '',
  backText: '',
  ink: '#ffffff',
  trim: '#1b1b22',
};
export const hasArt = (art: GarmentArt): boolean =>
  art.pattern !== 'none' ||
  art.front !== 'none' ||
  art.back !== 'none' ||
  !!art.frontText ||
  !!art.backText;

const encode = new Map(
  Object.entries({
    а: 'a',
    е: 'e',
    і: 'i',
    и: 'i',
    л: 'l',
    о: 'o',
    п: 'p',
    р: 'p',
    с: 'c',
    ц: 'c',
    я: 'a',
    '1': 'i',
    '0': 'o',
    '3': 'e',
  }),
);

/** Keeps police identifiers out of the civilian custom lettering, including mixed-script spelling. */
export function civilianLettering(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} .!?'’#\-\n]/gu, '')
    .slice(0, 60)
    .trim();
  const folded = [...text.toLowerCase()]
    .map(c => encode.get(c) ?? c)
    .join('')
    .replace(/[^a-z]/g, '');
  return /polic|polits|polizia|poliz|polij|npu/.test(folded) ||
    /пол[іи]ц|патруль|нпу|міліц/i.test(text.replace(/[^\p{L}]/gu, ''))
    ? ''
    : text;
}

export function garmentColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

export function normalizeArt(value: unknown, slot: ArtSlot): GarmentArt {
  const ink = value && typeof value === 'object' ? (value as Partial<GarmentArt>) : {};
  const printable = slot !== 'bottom';
  return {
    pattern: ART_PATTERNS.find(id => id === ink.pattern) ?? 'none',
    front: (printable && ART_PRINTS.find(id => id === ink.front)) || 'none',
    back:
      slot === 'back' || !printable ? 'none' : (ART_PRINTS.find(id => id === ink.back) ?? 'none'),
    frontText: printable ? civilianLettering(ink.frontText) : '',
    backText: slot === 'back' || !printable ? '' : civilianLettering(ink.backText),
    ink: garmentColor(ink.ink, BLANK_ART.ink),
    trim: garmentColor(ink.trim, BLANK_ART.trim),
  };
}

/** Pattern, front and back occupy separate cells of each garment row. */
export const ART_ATLAS_COLUMNS = 3;
export const ART_ATLAS_CELL = 128;
export const ART_ATLAS_PAD = 2;
