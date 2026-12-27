// Service clothing is an authored outfit. Its parts are never civilian wardrobe items.
export const POLICE_PARTS = {
  top: 'police-shirt-vest',
  bottom: 'police-cargo',
  shoes: 'police-boots',
  hat: 'police-cap',
  hair: 'police-hair',
} as const;

export const POLICE_COLORS = {
  shirt: 0x8fa7bf,
  navy: 0x16233a,
  boots: 0x15151a,
} as const;
