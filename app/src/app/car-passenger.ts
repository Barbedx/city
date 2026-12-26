// Riding in a local parked car or with a traffic driver. The driver retains their vehicle.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { forwardFromYawPitch } from '../camera/pose';
import type { EnterCandidate } from '../drive/city-enter';
import { findExitPlacement } from '../drive/onfoot';
import { seatWorldPose } from '../friends/car-key';
import { carDimensions } from '../traffic/car-model';
import type { Session } from './session';

interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed?: number;
}

export function createCarPassenger(s: Session) {
  let ride: { pose: Pose; dims: ReturnType<typeof carDimensions>; read: () => Pose | null } | null =
    null;
  let shownYaw = 0;
  const leave = (forced = false): void => {
    if (!ride) return;
    const { pose, dims } = ride;
    if (!forced && Math.abs(pose.speed ?? 0) > 1.2) {
      s.economy?.say('Дочекайтеся зупинки');
      return;
    }
    if (s.walker?.riding() && s.collision) {
      const exit = findExitPlacement(s.collision, s.water, {
        ...pose,
        halfLength: dims.length / 2,
        halfWidth: dims.width / 2,
        preferredExit: { x: dims.width / 2 + 0.85, z: 0 },
      });
      if (!exit && !forced) return;
      const at = exit ?? pose;
      s.walker.place(at.x, at.z, at.yaw);
      s.snapToWalker();
      s.input.setLook(at.yaw, 0);
    }
    ride = null;
    s.playerCamera.setScene(null);
    s.playerCamera.setHidden(false);
    s.playerCamera.setBodyVisible(true);
  };
  return {
    riding: () => ride !== null,
    leave,
    board(candidate: EnterCandidate) {
      if (ride || !s.walker || !s.onFoot()) return;
      const initial =
        candidate.source === 'parked'
          ? {
              ...candidate,
              y:
                s.surfaceIndex.heightAt(candidate.x, candidate.z) ??
                s.walker.groundAt(candidate.x, candidate.z),
            }
          : candidate;
      const model =
        candidate.source === 'parked'
          ? s.parkedCars?.modelOf(candidate.index)?.id
          : candidate.model;
      const dims = carDimensions(candidate.kind, model);
      const read = (): Pose | null => {
        if (candidate.source === 'traffic')
          return s.traffic?.snapshot().find(car => car.index === candidate.index) ?? null;
        if (candidate.source === 'runtime')
          return s.fleet?.list().find(car => car.id === candidate.id) ?? null;
        return s.collision?.parkedCar(candidate.index) &&
          !s.collision.isParkedTaken(candidate.index)
          ? initial
          : null;
      };
      const pose = read();
      if (!pose) return;
      ride = { pose, dims, read };
      shownYaw = pose.yaw;
      const seat = seatWorldPose(pose, 1, dims);
      s.emotes?.stop();
      s.walker.place(seat.x, seat.z, seat.yaw);
      s.walker.mount(input => {
        const at = seatWorldPose(ride!.pose, 1, dims);
        return { ...at, y: at.y - 0.8, yaw: input.yaw };
      }, true);
      s.snapToWalker();
      s.previous = s.current = { ...s.current!, x: seat.x, y: seat.y - 0.8, z: seat.z };
      s.input.setLook(pose.yaw, 0);
      s.playerCamera.setBodyVisible(false);
    },
    frame() {
      if (!ride) return;
      if (!s.walker?.riding() || !s.onFoot() || s.impacts.kind() || s.law?.detained())
        return leave(true);
      const pose = ride.read();
      if (!pose) return leave(true);
      ride.pose = pose;
      const look = s.input.getLook();
      const turn = pose.yaw - shownYaw;
      shownYaw = pose.yaw;
      const yaw = look.yaw + Math.atan2(Math.sin(turn), Math.cos(turn));
      s.input.setLook(yaw, look.pitch);
      const outside = s.playerCamera.shown !== 'first';
      s.playerCamera.setHidden(outside);
      if (!outside) return s.playerCamera.setScene(null);
      const way = forwardFromYawPitch(yaw, Math.min(0.15, look.pitch - 0.18));
      const aim = new Vector3(pose.x, pose.y + 1.3, pose.z);
      const eye = aim.subtract(
        new Vector3(way[0], way[1], way[2]).scale(Math.max(7, ride.dims.length)),
      );
      s.playerCamera.setScene({ aim, eye });
    },
    prompt(hint: HTMLElement) {
      hint.textContent =
        Math.abs(ride?.pose.speed ?? 0) > 1.2 ? 'Дочекайтеся зупинки' : 'G — вийти з машини';
      hint.style.display = '';
      s.touchControls.setCanEnter(true);
    },
  };
}
