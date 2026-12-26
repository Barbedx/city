import type { Session } from '../app/session';
import { MOTION_FLAG, type Motion } from '../net/motion';
import { FIGHT_RANGE_M, type FightClip, type GameEvent } from '../net/protocol';
import type { RoomLink } from '../net/room-link';
import { normalizeLook } from '../render/avatars/player-look';
import { playsRough } from '../render/avatars/player-wardrobe';
import type { Feet, Sight } from '../render/pedestrian-pick';

const SAME_FLOOR_M = 1.3;
const STEP_M = 0.25;
const FRONT_COS = 0.5;
const RAY_RADIUS_M = 0.45;
const ATTACK_S = 1.05;
const FLINCH_S = 0.45;
const ANIMATION_SPEED = 1.2;
const HEAD_LEVELS_M = [0.35, 0.85, 1.4];

type CombatPose = (id: number) => Motion | null;
type Action = { clip: FightClip | 'hit_body'; start: number; length: number };

export function createFriendsCombat(
  s: Session,
  link: RoomLink,
  pose: CombatPose,
  report: () => void,
) {
  const actions = new Map<number, Action>();

  const personAt = (id: number): Motion | null => {
    const p = link.players.get(id);
    if (
      link.status ||
      !p ||
      p.away ||
      p.lost ||
      p.car ||
      p.seat ||
      !playsRough(normalizeLook(p.look).body)
    )
      return null;
    const at = pose(id);
    return at?.mode === 'foot' &&
      !(
        at.flags &
        (MOTION_FLAG.CUFFED | MOTION_FLAG.FALLEN | MOTION_FLAG.INSIDE | MOTION_FLAG.AIR)
      ) &&
      !at.extra[1]
      ? at
      : null;
  };

  const clear = (a: Feet, b: Feet): boolean => {
    if (Math.abs(a.y - b.y) > SAME_FLOOR_M || !s.collision) return false;
    const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / STEP_M);
    for (let step = 1; step < steps; step++) {
      const t = step / steps;
      if (
        s.collision.collideCircle(
          a.x + t * (b.x - a.x),
          a.z + t * (b.z - a.z),
          0.1,
          undefined,
          true,
        ).hit
      )
        return false;
    }
    return true;
  };

  const aimedAt = (sight: Sight, person: Feet): boolean =>
    HEAD_LEVELS_M.some(height => {
      const x = person.x - sight.x;
      const y = person.y + height - sight.y;
      const z = person.z - sight.z;
      const along = x * sight.dx + y * sight.dy + z * sight.dz;
      return along > 0 && x * x + y * y + z * z - along * along < RAY_RADIUS_M ** 2;
    });

  return {
    personAt,
    pick(hero: Feet, sight: Sight | null, yaw: number, rayReach: number, frontReach: number) {
      if (!playsRough(s.look.body)) return null;
      let best: { id: number; distance: number } | null = null;
      for (const id of link.players.keys()) {
        if (id === link.you) continue;
        const person = personAt(id);
        if (!person) continue;
        const x = person.x - hero.x;
        const z = person.z - hero.z;
        const distance = Math.hypot(x, z);
        const inRay = distance <= rayReach && sight && aimedAt(sight, person);
        const inFront =
          distance <= frontReach && -Math.sin(yaw) * x - Math.cos(yaw) * z >= FRONT_COS * distance;
        if ((inRay || inFront) && (!best || distance < best.distance) && clear(hero, person))
          best = { id, distance };
      }
      return best;
    },
    swing(clip: FightClip) {
      if (link.status || link.players.size < 2) return;
      report();
      link.event({ k: 'swing', clip });
    },
    hit(id: number, from: Feet, reach: number): boolean {
      const to = personAt(id);
      if (!to || Math.hypot(from.x - to.x, from.z - to.z) > reach || !clear(from, to)) return false;
      report();
      link.event({ k: 'blow', target: id });
      return true;
    },
    onEvent(by: number, at: number, e: GameEvent) {
      if (e.k === 'swing') actions.set(by, { clip: e.clip, start: at, length: ATTACK_S });
      else if (e.k === 'takeCar') {
        const victim = link.players.get(e.driver);
        if (victim && playsRough(normalizeLook(victim.look).body))
          actions.set(e.driver, { clip: 'hit_body', start: at, length: FLINCH_S });
      } else if (e.k === 'blow') {
        actions.set(e.target, { clip: 'hit_body', start: at, length: FLINCH_S });
        if (e.target !== link.you || !s.walkerOnRoad() || s.walker?.riding()) return;
        const from = personAt(by);
        const here = s.walker!.get();
        if (
          from &&
          Math.hypot(from.x - here.x, from.z - here.z) <= FIGHT_RANGE_M &&
          clear(here, from)
        )
          s.brawl?.onBlow(from);
      }
    },
    action(id: number) {
      const action = actions.get(id);
      if (!action) return null;
      const timeS = Math.max(0, (link.roomNow() - action.start) / 1000);
      if (timeS < action.length) return { clip: action.clip, timeS: timeS * ANIMATION_SPEED };
      actions.delete(id);
      return null;
    },
    clear: (id: number) => actions.delete(id),
    reset: () => actions.clear(),
  };
}

export type FriendsCombat = ReturnType<typeof createFriendsCombat>;
