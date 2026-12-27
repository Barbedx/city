// Riding in a local parked car or with a traffic driver. The driver retains their vehicle.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { forwardFromYawPitch } from '../camera/pose';
import type { EnterCandidate } from '../drive/city-enter';
import { findExitPlacement } from '../drive/onfoot';
import { passengerFigurePose, seatWorldPose } from '../friends/car-key';
import { carRenderer } from '../traffic/car-renderer';
import { carDimensions } from '../traffic/car-model';
import type { Session } from './session';

interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed?: number;
}

const STOPPED_MPS = 0.1;

interface Ride {
  model?: string;
  pose: Pose;
  dims: ReturnType<typeof carDimensions>;
  read(): Pose | null;
  stop?: (stopping: boolean) => void;
  stopping: boolean;
}

export function createCarPassenger(s: Session) {
  let ride: Ride | null = null;
  let shownYaw = 0;
  const leave = (forced = false): void => {
    if (!ride) return;
    ride.pose = ride.read() ?? ride.pose;
    const { pose, dims } = ride;
    if (!forced && Math.abs(pose.speed ?? 0) > STOPPED_MPS) {
      ride.stopping = true;
      ride.stop?.(true);
      return;
    }
    if (s.walker?.riding() && s.collision) {
      const exit = findExitPlacement(s.collision, s.water, {
        ...pose,
        halfLength: dims.length / 2,
        halfWidth: dims.width / 2,
        preferredExit: { x: dims.width / 2 + 0.85, z: 0 },
      });
      if (!exit && !forced) {
        ride.stop?.(false);
        ride.stopping = false;
        s.economy?.say('Тут немає місця для виходу');
        return;
      }
      const at = exit ?? pose;
      s.walker.place(at.x, at.z, at.yaw);
      s.snapToWalker();
      s.input.setLook(at.yaw, 0);
    }
    ride.stop?.(false);
    ride = null;
    carRenderer(s.scene).setPassengerCar?.(null);
    s.playerCamera.setPassengerSeat(null);
    s.playerCamera.setScene(null);
    s.playerCamera.setHidden(false);
    s.playerCamera.setBodyVisible(true);
  };
  return {
    riding: () => ride !== null,
    model: () => ride?.model,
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
      const cabin = model ?? 'hero/sedan';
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
      const traffic = s.traffic;
      ride = {
        model,
        pose,
        dims,
        read,
        stopping: false,
        ...(candidate.source === 'traffic' &&
          traffic && {
            stop: (stopping: boolean) => traffic.setPassengerStop(candidate.index, stopping),
          }),
      };
      shownYaw = pose.yaw;
      const seat = seatWorldPose(pose, 1, dims, cabin);
      s.emotes?.stop();
      s.walker.place(seat.x, seat.z, seat.yaw);
      s.walker.mount(input => {
        const at = seatWorldPose(ride!.pose, 1, dims, cabin);
        return { ...at, y: at.y - 0.8, yaw: input.yaw };
      }, true);
      s.snapToWalker();
      s.previous = s.current = { ...s.current!, x: seat.x, y: seat.y - 0.8, z: seat.z };
      s.input.setLook(pose.yaw, 0);
      s.playerCamera.setPassengerSeat(passengerFigurePose(pose, 1, dims, cabin));
      carRenderer(s.scene).setPassengerCar?.(pose);
    },
    frame() {
      if (!ride) return;
      if (!s.walker?.riding() || !s.onFoot() || s.impacts.kind() || s.law?.detained())
        return leave(true);
      const pose = ride.read();
      if (!pose) return leave(true);
      ride.pose = pose;
      if (ride.stopping && Math.abs(pose.speed ?? 0) <= STOPPED_MPS) return leave();
      const look = s.input.getLook();
      const turn = pose.yaw - shownYaw;
      shownYaw = pose.yaw;
      const yaw = look.yaw + Math.atan2(Math.sin(turn), Math.cos(turn));
      s.input.setLook(yaw, look.pitch);
      const outside = s.playerCamera.shown !== 'first';
      s.playerCamera.setPassengerSeat(
        passengerFigurePose(pose, 1, ride.dims, ride.model ?? 'hero/sedan'),
      );
      carRenderer(s.scene).setPassengerCar?.(pose);
      if (!outside) return s.playerCamera.setScene(null);
      const way = forwardFromYawPitch(yaw, Math.min(0.15, look.pitch - 0.18));
      const aim = new Vector3(pose.x, pose.y + 1.3, pose.z);
      const eye = aim.subtract(
        new Vector3(way[0], way[1], way[2]).scale(Math.max(7, ride.dims.length)),
      );
      s.playerCamera.setScene({ aim, eye });
    },
    prompt(hint: HTMLElement) {
      const text = ride?.stopping
        ? 'Водій зупиняється…'
        : Math.abs(ride?.pose.speed ?? 0) > STOPPED_MPS
          ? 'G — попросити зупинитися'
          : 'G — вийти з машини';
      if (hint.textContent !== text) hint.textContent = text;
      hint.style.display = '';
      s.touchControls.setCanEnter(true);
    },
  };
}
