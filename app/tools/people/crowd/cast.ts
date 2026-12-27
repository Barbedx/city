// Which bodies are taken from the `humans` repository, how their faces and builds are set, and what
// each of them can wear. The names of the parts are what the game asks for: see crowd-wardrobe.ts and
// player-wardrobe.ts.
import { PEOPLE_SHAPES, type PeopleShape } from '../../../src/render/avatars/people-variants';
import { POLICE_PARTS } from '../../../src/render/avatars/police-wardrobe';
import {
  PLAYER_BODIES,
  WARDROBE_LANES,
  wardrobePart,
  type PlayerBody,
} from '../../../src/render/avatars/player-wardrobe';

/** Slot to item, as export.py reads it. */
type Wear = Record<string, string | boolean>;
export interface ShapeRequest {
  key: string;
  character: 'man' | 'woman' | 'girl' | 'boy';
  heightM: number;
  sliders: Record<string, number>;
  face: { brows?: string; beard?: string; beardAmount?: number; bald?: boolean };
  detail: 'crowd' | 'player';
  parts: { name: string; wear: Wear }[];
}

const part = (name: string, wear: Wear): ShapeRequest['parts'][number] => ({ name, wear });
const HEAD = part('head', { head: true });
const tops = (...items: string[]) => items.map(top => part(top, { top }));
const jacket = part('jacket', { top: 'tee', outer: 'jacket' });
const bottoms = (...items: string[]) => items.map(bottom => part(bottom, { bottom }));
const shoes = (...items: string[]) =>
  items.map(item => part(item === 'shoes' ? 'loafers' : item, { shoes: item }));
const hairs = (...items: string[]) => items.map(hair => part(hair, { hair }));
/** The same hair pressed down, to go under hats. */
const underHat = (...items: string[]) =>
  items.map(hair => part(`${hair}-hat`, { hair, hat: true }));
const hats = (...items: string[]) => items.map(hat => part(hat, { hat }));
const glasses = (item = 'round') => part('glasses', { glasses: item });
const backpack = part('backpack', { back: 'backpack' });
const neck = part('neckscarf', { neck: 'scarf' });

/** Nobody in the town frowns. */
const FRIENDLY = { smile: 0.85, browAngle: 0.45, browHeight: 0.4 };

type Body = Omit<ShapeRequest, 'key' | 'heightM' | 'detail'>;
const BASE = {
  womanSlim: {
    character: 'woman',
    sliders: { ...FRIENDLY, eyeSize: 0.55, cheekbones: 0.3 },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'shirt', 'longsleeve'),
      jacket,
      ...bottoms('jeans', 'skirt', 'leggings'),
      ...shoes('sneakers', 'flats'),
      ...hairs('bob', 'long', 'ponytail', 'bun'),
      ...underHat('long'),
      ...hats('sunhat', 'cap'),
      glasses(),
      backpack,
      neck,
    ],
  },
  womanFull: {
    character: 'woman',
    sliders: { ...FRIENDLY, weight: 0.42, faceRound: 0.4, cheeks: 0.3, eyeSize: 0.25 },
    face: { brows: 'arched' },
    parts: [
      HEAD,
      ...tops('tee', 'shirt', 'oversize'),
      jacket,
      ...bottoms('jeans', 'skirt', 'baggy'),
      ...shoes('sneakers', 'flats'),
      ...hairs('wavy', 'bob', 'bun', 'crop'),
      ...underHat('bob'),
      ...hats('sunhat', 'bucket'),
      glasses('square'),
      backpack,
      neck,
    ],
  },
  manSlim: {
    character: 'man',
    sliders: { ...FRIENDLY, muscle: 0.1, eyeSize: 0.3 },
    face: { brows: 'thick', beard: 'stubble', beardAmount: 0.3 },
    parts: [
      HEAD,
      ...tops('tee', 'shirt', 'hoodie'),
      jacket,
      ...bottoms('jeans', 'cargo', 'shorts'),
      ...shoes('sneakers', 'shoes'),
      ...hairs('sidepart', 'messy', 'curly'),
      ...underHat('sidepart'),
      ...hats('cap', 'beanie'),
      glasses('square'),
      backpack,
    ],
  },
  manFull: {
    character: 'man',
    sliders: { ...FRIENDLY, weight: 0.45, faceRound: 0.35, jawWidth: 0.2, age: 0.25 },
    face: { brows: 'thick', beard: 'beard', beardAmount: 0.75 },
    parts: [
      HEAD,
      ...tops('tee', 'shirt', 'longsleeve'),
      jacket,
      ...bottoms('jeans', 'sweatpants', 'shorts'),
      ...shoes('sneakers', 'shoes'),
      ...hairs('crop', 'sidepart', 'messy'),
      ...underHat('crop'),
      ...hats('cap', 'bucket'),
      glasses(),
      backpack,
    ],
  },
  teenGirl: {
    character: 'woman',
    sliders: { ...FRIENDLY, weight: -0.2, faceRound: 0.35, eyeSize: 0.7, chinLength: -0.25 },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'hoodie', 'oversize'),
      jacket,
      ...bottoms('jeans', 'skirt', 'baggy'),
      ...shoes('sneakers'),
      ...hairs('long', 'ponytail', 'wavy', 'pigtails'),
      ...underHat('long'),
      ...hats('cap', 'beanie', 'headphones'),
      glasses(),
      backpack,
    ],
  },
  teenBoy: {
    character: 'man',
    sliders: {
      ...FRIENDLY,
      weight: -0.35,
      muscle: -0.3,
      faceRound: 0.4,
      jawWidth: -0.3,
      chinLength: -0.3,
      eyeSize: 0.75,
      neckWidth: -0.35,
    },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'hoodie', 'oversize'),
      jacket,
      ...bottoms('jeans', 'baggy', 'shorts'),
      ...shoes('sneakers'),
      ...hairs('messy', 'curly', 'spiky', 'crop'),
      ...underHat('messy'),
      ...hats('cap', 'beanie', 'headphones'),
      glasses(),
      backpack,
    ],
  },
  girl: {
    character: 'girl',
    sliders: { ...FRIENDLY, eyeSize: 0.55 },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'longsleeve', 'hoodie'),
      ...bottoms('jeans', 'skirt', 'leggings'),
      ...shoes('sneakers'),
      ...hairs('pigtails', 'ponytail', 'long', 'bob'),
      ...underHat('long'),
      ...hats('bucket', 'catears'),
      backpack,
    ],
  },
  boy: {
    character: 'boy',
    sliders: { ...FRIENDLY, eyeSize: 0.6 },
    face: { brows: 'natural' },
    parts: [
      HEAD,
      ...tops('tee', 'longsleeve', 'hoodie'),
      ...bottoms('jeans', 'shorts', 'sweatpants'),
      ...shoes('sneakers'),
      ...hairs('sidepart', 'messy', 'curly', 'crop'),
      ...underHat('messy'),
      ...hats('cap', 'bucket'),
      backpack,
    ],
  },
  oldWoman: {
    character: 'woman',
    sliders: {
      ...FRIENDLY,
      weight: 0.5,
      age: 0.76,
      muscle: -0.3,
      faceRound: 0.4,
      cheeks: 0.4,
      mouthWidth: 0.1,
    },
    face: { brows: 'thin' },
    parts: [
      HEAD,
      ...tops('shirt', 'longsleeve'),
      jacket,
      ...bottoms('skirt', 'baggy'),
      ...shoes('flats', 'sneakers'),
      ...hairs('bun', 'bob', 'curly'),
      ...underHat('bob'),
      ...hats('sunhat'),
      glasses(),
      neck,
    ],
  },
  oldMan: {
    character: 'man',
    sliders: { ...FRIENDLY, weight: 0.3, age: 0.9, muscle: -0.4, earSize: 0.3 },
    face: { brows: 'thick', beard: 'moustache', beardAmount: 0.95 },
    parts: [
      HEAD,
      ...tops('shirt', 'longsleeve'),
      jacket,
      ...bottoms('jeans', 'baggy'),
      ...shoes('shoes', 'sneakers'),
      ...hairs('crop', 'sidepart'),
      ...underHat('crop'),
      ...hats('sunhat'),
      glasses('square'),
    ],
  },
} satisfies Record<string, Body>;

const CROWD: Record<PeopleShape, Body> = {
  ...BASE,
  elderWoman: {
    ...BASE.oldWoman,
    sliders: {
      age: 1,
      muscle: -0.7,
      weight: -0.2,
      cheekbones: 0.62,
      eyeFold: 0.7,
      noseLength: 0.4,
      smile: 0.35,
    },
    face: { brows: 'natural' },
  },
  elderMan: {
    ...BASE.oldMan,
    sliders: {
      age: 1,
      muscle: -0.65,
      weight: -0.32,
      jawWidth: -0.35,
      earSize: 0.5,
      noseHump: 0.48,
      smile: 0.26,
    },
    face: { brows: 'thick', beard: 'beard', beardAmount: 0.92 },
  },
  womanHeavy: {
    ...BASE.womanFull,
    sliders: {
      age: 0.48,
      muscle: 0.18,
      weight: 1,
      neckWidth: 0.4,
      faceFat: 0.74,
      cheeks: 0.45,
      smile: 0.56,
    },
    face: { brows: 'natural' },
  },
  manHeavy: {
    ...BASE.manFull,
    sliders: {
      age: 0.52,
      muscle: 0.32,
      weight: 1,
      neckWidth: 0.58,
      faceFat: 0.7,
      jawWidth: 0.36,
      smile: 0.42,
    },
    face: { brows: 'thick', beard: 'moustache', beardAmount: 0.74 },
  },
};

const POLICE_WARDROBE = [
  part(POLICE_PARTS.top, { top: 'shirt', outer: 'vest', neck: 'tie', police: true }),
  part(POLICE_PARTS.bottom, { bottom: 'cargo' }),
  part(POLICE_PARTS.shoes, { shoes: 'boots', police: true }),
  part(POLICE_PARTS.hat, { hat: 'cap', police: true }),
  part(POLICE_PARTS.hair, { hair: 'crop', hat: true, police: true }),
];

function playerWardrobe(body: PlayerBody): ShapeRequest['parts'] {
  const { items, adult } = PLAYER_BODIES[body];
  const parts = [
    part('head', { head: true, separateHands: true }),
    part('hands', { hands: true }),
    part('bare-feet', { bareFeet: true }),
  ];
  for (const slot of WARDROBE_LANES) {
    for (const item of items[slot]) {
      if (item === 'none' || (slot === 'hair' && item === 'buzz')) continue;
      const name = wardrobePart(slot, item);
      const wear = { [slot]: slot === 'shoes' && item === 'loafers' ? 'shoes' : item };
      parts.push(part(name, wear));
      if (slot === 'hair') parts.push(part(`${name}-hat`, { ...wear, hat: true }));
      if (slot === 'top') parts.push(part(`${name}-under-outer`, { ...wear, underOuter: true }));
      if (slot === 'bag' || slot === 'back' || slot === 'neck')
        parts.push(part(`${name}-over-outer`, { ...wear, overOuter: true }));
      if (slot === 'bottom' && adult)
        parts.push(part(`${name}-bare-waist`, { ...wear, bareWaist: true }));
    }
  }
  if (adult) {
    parts.push(...POLICE_WARDROBE);
    parts.push(part('base-top', { baseTop: true }));
    parts.push(part('base-top-under-outer', { baseTop: true, underOuter: true }));
    parts.push(part('base-bottom', { baseBottom: true }));
    if (body === 'woman') parts.push(part('swimsuit-legs', { swimsuitLegs: true }));
  }
  return parts;
}

const PLAYER: Record<PlayerBody, Pick<ShapeRequest, 'character' | 'sliders' | 'face'>> = {
  youth: CROWD.teenBoy,
  girl13: CROWD.teenGirl,
  boy: CROWD.boy,
  girl: CROWD.girl,
  man: CROWD.manSlim,
  woman: CROWD.womanSlim,
};

export const CROWD_SHAPES: ShapeRequest[] = (Object.keys(CROWD) as PeopleShape[]).map(key => ({
  key,
  heightM: PEOPLE_SHAPES[key],
  detail: 'crowd',
  ...CROWD[key],
  parts: /^(man|woman)/.test(key) ? [...CROWD[key].parts, ...POLICE_WARDROBE] : CROWD[key].parts,
}));
export const PLAYER_SHAPES: ShapeRequest[] = (Object.keys(PLAYER) as PlayerBody[]).map(body => ({
  key: `player-${body}`,
  heightM: PLAYER_BODIES[body].heightM,
  detail: 'player',
  character: PLAYER[body].character,
  sliders: PLAYER[body].sliders,
  face: PLAYER[body].face,
  parts: playerWardrobe(body),
}));
