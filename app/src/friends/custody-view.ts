import type { Session } from '../app/session';
import { placeBody } from '../camera/player-knockdown';
import { MOTION_FLAG, type Motion } from '../net/motion';
import type { Spot } from '../net/protocol';
import { createPoliceCar, type PoliceCar } from '../police/police-car-mesh';
import { createPlayerFigure } from '../render/avatars/player-figure';
import { DEFAULT_LOOK } from '../render/avatars/player-look';

const OFFICER_HEIGHT_M = 1.76;

export function createCustodyView(s: Session) {
  let officer: ReturnType<typeof createPlayerFigure> | null = null;
  let car: PoliceCar | null = null;
  const dispose = () => {
    officer?.dispose();
    car?.dispose();
    officer = car = null;
  };
  return {
    show(m: Motion, parked: Spot | null | undefined, dt: number, now: number) {
      const riding = !!(m.flags & MOTION_FLAG.CUSTODY_RIDE);
      if (!riding && !(m.flags & MOTION_FLAG.CUFFED)) return dispose();
      if (riding) {
        officer?.dispose();
        officer = null;
      } else {
        if (!officer) {
          officer = createPlayerFigure(s.scene, 'friend-escort', OFFICER_HEIGHT_M);
          officer.setLook({ ...DEFAULT_LOOK, body: 'man' });
          officer.setServiceUniform('police');
        }
        const sin = Math.sin(m.yaw);
        const cos = Math.cos(m.yaw);
        const x = m.x + sin * 0.6 + cos * 0.65;
        const z = m.z + cos * 0.6 - sin * 0.65;
        const y = s.surfaceIndex.heightAt(x, z) ?? m.y;
        placeBody(officer.root, { x, y, z }, OFFICER_HEIGHT_M, m.yaw, 0);
        officer.step(
          { dt, metres: Math.hypot(m.vx, m.vz) * dt, airborne: false, windup: false },
          y,
        );
      }
      const spot = riding ? m : parked;
      if (spot && s.fleet) {
        car ??= createPoliceCar(s.scene, s.fleet, s.carLibrary?.specs ?? []);
        if (car) {
          s.fleet.setPose(car.mesh, spot.x, spot.y, spot.z, spot.yaw);
          car.flash(now / 1000);
        }
      } else {
        car?.dispose();
        car = null;
      }
    },
    dispose,
  };
}
