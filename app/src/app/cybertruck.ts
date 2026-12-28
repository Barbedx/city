// The one Cybertruck of the town: waits by the road next to the place the game starts at.
import { CYBERTRUCK_MODEL } from '../drive/water-rules';
import type { Session } from './session';
import { createSpawnCar } from './spawn-cars';

export const createCybertruck = (s: Session): (() => void) =>
  createSpawnCar(s, { kind: 'van', model: CYBERTRUCK_MODEL, fromSpawn: { x: 14, z: -10 } });
