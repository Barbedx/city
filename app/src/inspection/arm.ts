import type { DynamicObstacles } from '../drive/drive-arms';
import { ARM_M, offset, type Heading } from './roadside';

const SLOT = -1;
const LIFT_S = 1.15;
const END_OF_CONTACT = 0.62;

/** One moving arm shared by traffic, driver collision and drawing. The
 * railway deck exemption still belongs to the original crossings. */
export function createPostArm(stop: Heading) {
  const a = offset(stop, ARM_M / 2, 0),
    b = offset(stop, -ARM_M / 2, 0);
  const minX = Math.min(a.x, b.x),
    minZ = Math.min(a.z, b.z),
    maxX = Math.max(a.x, b.x),
    maxZ = Math.max(a.z, b.z);
  const body = { ...stop, length: 0.25, width: ARM_M };
  let lift = 0;
  return {
    get down() {
      return lift < END_OF_CONTACT;
    },
    body,
    raise(dt: number) {
      lift = Math.min(1, lift + dt / LIFT_S);
      return lift * lift * (3 - 2 * lift);
    },
    alongside(rail: DynamicObstacles | null): DynamicObstacles {
      return {
        onDeck(slot, x, z) {
          return slot !== SLOT && !!rail?.onDeck(slot, x, z);
        },
        forEachArm(x1, z1, x2, z2, visit) {
          rail?.forEachArm(x1, z1, x2, z2, visit);
          if (x1 > maxX || z1 > maxZ || x2 < minX || z2 < minZ) return;
          visit(SLOT, 'inspection', a.x, a.z, b.x, b.z, lift < END_OF_CONTACT);
        },
      };
    },
  };
}

export type PostArm = ReturnType<typeof createPostArm>;
