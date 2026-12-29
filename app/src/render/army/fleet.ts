import type { Scene } from '@babylonjs/core/scene';
import { LENGTH_M, WIDTH_M } from '../../army/armour';
import { CARRIER, PICKUP } from '../../army/carrier';
import type { GroundUnit } from '../../army/engagement';
import { createCarrier } from './carrier';
import { createTank } from './vehicles';

// Patrol and studio share constructors, including models without a GLB.
function truck(id: string, size: typeof CARRIER | typeof PICKUP) {
  return {
    id,
    size,
    create: (scene: Scene, details = true) => createCarrier(scene, details, size),
  };
}
export const GROUND_FLEET = {
  carrier: truck('army-carrier', CARRIER),
  escort: truck('army-pickup', PICKUP),
  tank: {
    id: 'army-tank',
    size: { length: LENGTH_M, width: WIDTH_M, height: 2.5 },
    create: createTank,
  },
} satisfies Record<
  GroundUnit,
  {
    id: string;
    size: { length: number; width: number; height: number };
    create: (scene: Scene) => { dispose(): void };
  }
>;
