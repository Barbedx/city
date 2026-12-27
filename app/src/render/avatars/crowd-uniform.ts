// Service uniforms are authored outfits; civilian colour and clothing choices stay independent.
import { dress, type CrowdOutfit, type DressedAs } from './crowd-wardrobe';
import type { ShapePieces } from './crowd-format';
import { PATTERN } from './crowd-pattern';
import { POLICE_COLORS, POLICE_PARTS } from './police-wardrobe';

const WHITE = 0xe9eef2;
const RED = 0xd6322a;

export function uniform(person: DressedAs, shape: ShapePieces, medic = false): CrowdOutfit {
  const has = (part: string): boolean => part in shape.parts;
  const first = (...names: string[]): string => names.find(has) ?? names[0]!;
  const usual = dress({ ...person, habit: 'plain', running: false }, shape);
  const hat = !medic && has(POLICE_PARTS.hat) ? POLICE_PARTS.hat : 'cap';
  const covered = has(hat);
  const chosenHair = Object.keys(shape.parts).find(
    name =>
      name.endsWith('-hat') === covered &&
      /^(sidepart|crop|long|messy|bob|ponytail|bun)/.test(name),
  );
  const palette = [...usual.palette];
  palette[1] = medic ? WHITE : POLICE_COLORS.shirt;
  palette[2] = POLICE_COLORS.navy;
  palette[3] = POLICE_COLORS.boots;
  palette[5] = medic ? WHITE : POLICE_COLORS.navy;
  palette[8] = medic ? WHITE : POLICE_COLORS.navy;
  palette[11] = POLICE_COLORS.navy;
  const parts = [
    'head',
    medic ? first('shirt', 'longsleeve') : first(POLICE_PARTS.top, 'shirt', 'longsleeve'),
    medic ? first('jeans', 'cargo') : first(POLICE_PARTS.bottom, 'cargo', 'jeans'),
    medic
      ? first('loafers', 'sneakers', 'flats')
      : first(POLICE_PARTS.shoes, 'loafers', 'sneakers', 'flats'),
  ];
  const hair = !medic && has(POLICE_PARTS.hair) ? POLICE_PARTS.hair : chosenHair;
  if (hair) parts.push(hair);
  if (covered) parts.push(hat);
  return {
    ...usual,
    parts,
    props: [],
    palette,
    pattern: medic ? PATTERN.block : PATTERN.plain,
    patternColor: RED,
  };
}
