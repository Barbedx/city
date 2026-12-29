// Breaking boulders in the yard in the running game: a blow, a crack, and gravel in the end. The
// rules are in police/stones.ts.
import { boxFromPose } from '../drive/city-collision';
import { HELP_AFTER_S } from '../police/community-work';
import { STONE_QUESTIONS } from '../police/litter';
import {
  BLOWS,
  nearestStone,
  STONE_HALF_M,
  STONE_REACH_M,
  STONES,
  stonesDone,
  type Stones,
} from '../police/stones';
import { toWorld, yawOf } from '../site/police/plan';
import { ARROW_M, type Yard, type YardJob } from './custody-work';

/** One blow after another, s; the pick is on the stone after a part of it. */
const SWING_S = 0.42;
const DOWN_S = 0.16;
/** The pick over the shoulder and in the stone, rad. */
const RAISED = 0.7;
const STRUCK = -2;
const CHIPS = 7;

const SOLID_ID = 900_010;
const solidId = (index: number): number => SOLID_ID + index;

export function stonesJob(stones: Stones): YardJob {
  let yard: Yard;
  /** Since the last blow, s. */
  let swingS = SWING_S;
  /** The boulder under the pick until the blow lands. */
  let struck: number | null = null;

  /** The boulder in front of the player. */
  const reached = (): number | null => {
    const near = nearestStone(stones, yard.where());
    return yard.free() && near && near.metres <= STONE_REACH_M ? near.index : null;
  };
  const land = (index: number): void => {
    const left = --stones[index]!;
    const at = yard.ground(STONES[index]!, 0.5);
    yard.thud(left === 0);
    yard.spark(at);
    if (left > 0) return;
    yard.s.collision?.removeSolid(solidId(index));
    for (let i = 0; i < CHIPS; i++) {
      const angle = (i / CHIPS) * Math.PI * 2;
      const { u, v } = STONES[index]!;
      yard.fly('chip', at, yard.ground({ u: u + Math.cos(angle), v: v + Math.sin(angle) }));
    }
    yard.note(659, 0.1);
    yard.note(880, 0.2);
    const whole = stones.filter(blows => blows > 0).length;
    // After the first one and past the middle.
    if (whole === stones.length - 1 || whole === 1) yard.ask(STONE_QUESTIONS);
  };

  return {
    idler: 'Не довбаєш',
    start(given) {
      yard = given;
      stones.forEach((left, i) => {
        const { x, z } = toWorld(STONES[i]!.u, STONES[i]!.v);
        if (left > 0)
          yard.s.collision?.setSolid(
            solidId(i),
            boxFromPose(x, z, yawOf(0, 1), STONE_HALF_M, STONE_HALF_M),
          );
      });
    },
    step(dt) {
      swingS += dt;
      if (struck === null || swingS < DOWN_S) return;
      land(struck);
      struck = null;
    },
    draw(show, over) {
      stones.forEach((left, i) => {
        const at = yard.ground(STONES[i]!);
        show(left > 0 ? `stone${BLOWS - left}` : 'gravel', at, i * 1.7);
      });
      if (over) return;
      const { yaw } = yard.s.walker!.get();
      const down = Math.min(1, swingS / DOWN_S);
      const back = Math.max(0, Math.min(1, (swingS - DOWN_S) / (SWING_S - DOWN_S)));
      show('pick', yard.hand(), yaw, RAISED + (STRUCK - RAISED) * (down - back));
    },
    goal() {
      const near = nearestStone(stones, yard.where());
      return near && { at: STONES[near.index]!, up: ARROW_M + 0.3 };
    },
    done: () => stonesDone(stones),
    asked() {
      const index = reached();
      if (index === null) return null;
      const title = `Ще ударів: ${stones[index]}`;
      return { icon: '🪨', title, note: '', options: STRIKE, hint: null, key: 'F' };
    },
    answer(index) {
      const stone = reached();
      if (index !== 0 || stone === null || swingS < SWING_S) return;
      const { x, z } = yard.s.walker!.get();
      const to = toWorld(STONES[stone]!.u, STONES[stone]!.v);
      yard.s.walker!.place(x, z, Math.atan2(x - to.x, z - to.z));
      swingS = 0;
      struck = stone;
      yard.worked();
      yard.s.playerCamera.body.act('hook', { firm: true, speed: 1.6 });
    },
    caption() {
      if (reached() !== null) return 'Бий кайлом!';
      if (yard.idleS() > HELP_AFTER_S) return 'Іди до зеленої стрілки';
      return stones.every(left => left === BLOWS)
        ? 'Бери кайло й підійди до каменя'
        : 'Далі, до наступного каменя!';
    },
    praise: () => 'Щебеню вистачить на три ями! Ну, на дві. Справу закрито 🎉',
    progress() {
      const whole = stones.filter(left => left > 0).length;
      return { icon: '⛏️', all: stones.length, done: stones.length - whole, note: '· каміння' };
    },
    places: () => STONES.slice(0, stones.length),
    dispose() {
      stones.forEach((_, i) => yard.s.collision?.removeSolid(solidId(i)));
    },
  };
}

const STRIKE = [{ icon: '⛏️', name: 'Бий!' }] as const;
