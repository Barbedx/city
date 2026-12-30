import type { Session } from '../app/session';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { MOTION_FLAG, type Motion } from '../net/motion';

const MAX_SPEED_MPS = 140;
const HOUSE_PHASES = ['desk', 'process', 'choice', 'lead', 'cell', 'open'];
/** Free hands and nobody beside them. */
const YARD_PHASES = ['work', 'closed'];

export function capture(
  s: Session,
  seq: number,
  time: number,
  last: Motion | undefined,
  carSeat: boolean,
): Motion | null {
  const heli = s.heliActive ? s.helicopter : null;
  const car = s.driveActive ? s.drive : null;
  const foot = s.site?.get() ?? s.current;
  const phase = s.law?.custodyPhase();
  const seat = !phase && !heli && !car && !carSeat ? (s.buses?.seat() ?? null) : null;
  const pose = heli?.pose() ?? car?.pose() ?? foot;
  if (!pose) return null;
  const { x, z } = pose;
  const y = seat ? seat.floorY : pose.y;
  const yaw = seat?.seated ? seat.yaw : pose.yaw;
  const dt = last ? (time - last.time) / 1000 : 0;
  const moving =
    last && dt > 0 && Math.hypot(x - last.x, y - last.y, z - last.z) < dt * MAX_SPEED_MPS;
  const air = !car && !heli && !seat && !carSeat && !foot?.grounded;
  const mode = heli ? 'heli' : car ? 'car' : !phase && (seat || carSeat) ? 'rider' : 'foot';
  let flags = heli?.wrecked ? MOTION_FLAG.WRECKED : air ? MOTION_FLAG.AIR : 0;
  if (phase === 'drive') flags |= MOTION_FLAG.CUSTODY_RIDE;
  else if (phase && HOUSE_PHASES.includes(phase)) flags |= MOTION_FLAG.INSIDE;
  else if (phase && !YARD_PHASES.includes(phase)) flags |= MOTION_FLAG.CUFFED;
  if (s.impacts.kind()) flags |= MOTION_FLAG.FALLEN;
  const rest = mode === 'foot' ? foot?.sitting : null;
  return {
    ...{ x, y, z, yaw, time, seq, mode, flags },
    vx: moving ? (x - last.x) / dt : 0,
    vy: moving ? (y - last.y) / dt : 0,
    vz: moving ? (z - last.z) / dt : 0,
    extra: [
      car ? frontWheelAngle(car.motion()) : mode === 'foot' ? (foot?.tuck ?? 0) : 0,
      !seat && !carSeat && foot?.swimming ? 1 : 0,
      seat ? (seat.seated ? 1 : -1) : carSeat ? 1 : (rest?.share ?? 0),
      rest ? (rest.dangling ? -1 : 1) * (rest.height + 0.1) : 0,
    ],
  };
}
