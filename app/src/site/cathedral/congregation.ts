import type { PeopleShape } from '../../render/avatars/people-variants';

/** Along the edges of the carpet: both entrances and the central aisle stay clear. */
export const SERVICE: { shape: PeopleShape; u: number; v: number }[] = [
  { shape: 'elderMan', u: 7.65, v: -1.23 },
  { shape: 'oldWoman', u: 4.35, v: 1.58 },
  { shape: 'womanHeavy', u: 3.45, v: -1.67 },
  { shape: 'girl', u: 3.66, v: -2.36 },
  { shape: 'manHeavy', u: 1.86, v: 2.56 },
  { shape: 'elderWoman', u: 1.96, v: 1.42 },
  { shape: 'oldMan', u: 1.74, v: -2.86 },
  { shape: 'womanSlim', u: -1.92, v: 1.85 },
  { shape: 'teenGirl', u: -2.18, v: 2.66 },
  { shape: 'manSlim', u: -2.86, v: -1.54 },
  { shape: 'elderWoman', u: -2.71, v: -2.65 },
];
