import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Session } from '../app/session';
import { MOTION_FLAG, type Motion } from '../net/motion';
import { FIGHT_CLIPS, type Player } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { normalizeLook } from '../render/avatars/player-look';
import { carKind } from '../replay/kind-car';
import { heliKind } from '../replay/kind-craft';
import { heroKind } from '../replay/kind-hero';
import type { Puppet } from '../replay/kinds';
import { CAR_KINDS, CAR_PAINTS, carDimensions, type CarKind } from '../traffic/car-model';
import { CYBER_MODEL, decodeCarModel, seatWorldPose } from './car-key';
import type { FriendsCombat } from './combat';
import { createCustodyView } from './custody-view';
import type { createFriendsSocial } from './social';

const LABEL_RANGE_M = 120;
const DRAW_RANGE_M = 600;
const WALK_LABEL_M = 2.2;
const HELI_LABEL_M = 4;

interface Actor {
  key: string;
  body: Puppet;
  label: HTMLElement;
  custody: ReturnType<typeof createCustodyView>;
}

function carInfo(s: Session, p: Player) {
  const car = p.car;
  if (!car || !CAR_KINDS.some(k => k === car.kind)) return '';
  const model = decodeCarModel(car.model);
  const known = model === CYBER_MODEL || s.carLibrary?.specs.some(spec => spec.id === model);
  return [car.kind, car.paint % CAR_PAINTS.length, known ? model : ''].join('|');
}

function resolveSeat(
  s: Session,
  link: RoomLink,
  p: Player,
  getDriverPose: (id: number) => Motion | null,
) {
  if (!p.seat) return null;
  const driver = link.players.get(p.seat.driver);
  const carPose =
    p.seat.driver === link.you && s.driveActive && s.drive
      ? s.drive.pose()
      : driver?.car
        ? getDriverPose(p.seat.driver)
        : null;
  if (!carPose) return null;
  const dc = p.seat.driver === link.you ? s.drivenCar : driver?.car;
  const kind = (CAR_KINDS.some(k => k === dc?.kind) ? dc!.kind : 'sedan') as CarKind;
  const model = decodeCarModel(dc?.model ?? '');
  const seat = seatWorldPose(
    carPose,
    p.seat.place,
    carDimensions(kind, model || undefined),
    model || 'hero/sedan',
  );
  return { ...seat, labelY: carPose.y + WALK_LABEL_M + 0.3 * p.seat.place };
}

export async function createFriendsActors(
  s: Session,
  link: RoomLink,
  getDriverPose: (id: number) => Motion | null,
  combat: FriendsCombat,
  social: ReturnType<typeof createFriendsSocial>,
) {
  const [foot, car, heli] = await Promise.all([
    heroKind.createStage(s),
    carKind.createStage(s),
    heliKind.createStage(s),
  ]);
  const actors = new Map<number, Actor>();
  const remove = (id: number) => {
    const actor = actors.get(id);
    actor?.body.dispose();
    actor?.label.remove();
    actor?.custody.dispose();
    actors.delete(id);
  };
  const clear = () => actors.forEach((_, id) => remove(id));
  return {
    remove,
    clear,
    dispose() {
      clear();
      for (const stage of [foot, car, heli]) stage.dispose();
    },
    show(p: Player, m: Motion, dt: number, now: number) {
      const camera = s.scene.activeCamera;
      if (!camera) return;
      const view = camera.viewport.toGlobal(innerWidth, innerHeight);
      const id = p.id;
      const seatPose = resolveSeat(s, link, p, getDriverPose);
      const inCar = seatPose !== null;
      const pose = seatPose ?? m;
      const labelY = seatPose
        ? seatPose.labelY
        : m.y + (m.mode === 'heli' ? HELI_LABEL_M : WALK_LABEL_M);
      const point = new Vector3(pose.x, labelY, pose.z);
      const distance = Vector3.Distance(camera.globalPosition, point);
      if (distance > DRAW_RANGE_M) {
        remove(id);
        return;
      }
      const stageKind = inCar || m.mode === 'rider' ? 'foot' : m.mode;
      const stage = stageKind === 'car' ? car : stageKind === 'heli' ? heli : foot;
      const info =
        stage === car ? carInfo(s, p) : stage === foot ? JSON.stringify(normalizeLook(p.look)) : '';
      const key = stageKind + info;
      let actor = actors.get(id);
      if (actor?.key !== key) {
        remove(id);
        if (stage === car && !info) return;
        const body = stage.puppet(info);
        if (!body) return;
        const label = document.createElement('span');
        label.className = 'friend-name';
        document.body.append(label);
        actor = { key, body, label, custody: createCustodyView(s) };
        actors.set(id, actor);
      }
      const riding = inCar || m.mode === 'rider';
      const activeEmote = stage === foot && !inCar ? social.emote(id, now) : null;
      const action = stage === foot && !riding ? combat.action(id) : null;
      const actionIndex =
        action?.clip === 'hit_body'
          ? FIGHT_CLIPS.length
          : FIGHT_CLIPS.findIndex(clip => clip === action?.clip);
      const { x, y, z, yaw } = pose;
      const transporting = !!(m.flags & MOTION_FLAG.CUSTODY_RIDE);
      actor.custody.show(m, p.custodyCar, dt, now);
      actor.body.apply(
        {
          ...{ x, y, z, yaw, running: 1 },
          vy: riding ? 0 : m.vy,
          air: riding ? 0 : m.flags & MOTION_FLAG.AIR,
          swim: riding ? 0 : m.extra[1],
          rest: m.mode === 'foot' ? m.extra[2] : 0,
          seatHeight: Math.abs(m.extra[3]) - 0.1,
          dangling: Number(m.extra[3] < 0),
          tuck: m.mode === 'foot' ? m.extra[0] : 0,
          wheels: inCar ? 0 : m.extra[0],
          wrecked: inCar ? 0 : m.flags & MOTION_FLAG.WRECKED,
          rider: riding ? 1 : 0,
          seated: inCar || transporting || (riding && m.extra[2] > 0.5) ? 1 : 0,
          hidden: transporting ? 1 : 0,
          cuffed: m.flags & MOTION_FLAG.CUFFED,
          roomAction: actionIndex + 1,
          roomActionS: action?.timeS ?? 0,
          fallen: m.flags & MOTION_FLAG.FALLEN ? 1 : 0,
          emote: activeEmote ? activeEmote.index : 0,
          emoteS: activeEmote ? (now - activeEmote.startedAt) / 1000 : 0,
        },
        dt,
      );
      const screen = Vector3.Project(
        point,
        Matrix.IdentityReadOnly,
        s.scene.getTransformMatrix(),
        view,
      );
      const { label } = actor;
      label.hidden = distance > LABEL_RANGE_M || screen.z < 0 || screen.z > 1;
      if (!label.hidden) {
        const suffix =
          m.flags & (MOTION_FLAG.CUFFED | MOTION_FLAG.CUSTODY_RIDE)
            ? ' · затримано'
            : inCar
              ? ' · у машині'
              : m.mode === 'rider'
                ? ' · в автобусі'
                : '';
        const state = p.lost ? ' · немає зв’язку' : p.away ? ' · відійшов' : '';
        const text = p.nick + suffix + state + social.bubble(id, now);
        if (label.textContent !== text) label.textContent = text;
        label.style.transform = `translate(${screen.x}px,${screen.y}px) translate(-50%,-100%)`;
      }
    },
  };
}
