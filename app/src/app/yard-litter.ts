// Sorting the litter of the yard in the running game: it flies into the bag, and at the bins every
// piece waits for the right one. The rules are in police/community-work.ts and police/litter.ts.
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  atBins,
  BAG_HOLDS,
  bagFull,
  BIN,
  binSpot,
  goal,
  HELP_AFTER_S,
  HELP_REACH_M,
  inBag,
  LITTER,
  nextToSort,
  onGround,
  pickUp,
  Place,
  REACH_M,
  SACK_HOPS,
  sortInto,
  workDone,
  type Spot,
  type Work,
} from '../police/community-work';
import { BINS, QUESTIONS, THINGS } from '../police/litter';
import { yawOf } from '../site/police/plan';
import { ARROW_M, FLY_S, type Yard, type YardJob } from './custody-work';

const BIN_ARROW_M = 1.9;
const BIN_UP_M = 1.2;
/** The wind takes the sack this long, s, from a player this near, m. */
const HOP_S = 0.7;
const HOP_FROM_M = 1.9;
/** The notes a full bag climbs, Hz. */
const NOTES = [523, 587, 659, 784] as const;

export function litterJob(work: Work): YardJob {
  let yard: Yard;
  /** Where the pieces lie now: the wind moves the sack. */
  const spots: Spot[] = LITTER.map(({ u, v }) => ({ u, v }));
  const sack = LITTER.findIndex(({ kind }) => kind === 'sack');
  let hops = 0;
  let hop: { from: Spot; timeS: number } | null = null;
  let timeS = 0;
  /** At the bins: the camera has turned to them. */
  let facing = false;
  /** The piece that went into a wrong bin and came back. */
  let missed: number | null = null;
  let mistakes = 0;
  let sorted = 0;

  /** The empty sack flies off as the player comes near. */
  const blow = (dt: number, from: Spot): void => {
    if (hop) {
      hop.timeS += dt;
      if (hop.timeS < HOP_S) return;
      hop = null;
    }
    const next = SACK_HOPS[hops];
    const at = spots[sack]!;
    const near = Math.hypot(at.u - from.u, at.v - from.v) < HOP_FROM_M;
    if (work[sack] !== Place.Ground || !next || !near || bagFull(work)) return;
    hop = { from: { ...at }, timeS: 0 };
    hops++;
    spots[sack] = next;
  };
  const lying = (i: number): Vector3 => {
    if (i !== sack || !hop) return yard.ground(spots[i]!);
    const share = hop.timeS / HOP_S;
    const { from } = hop;
    const to = spots[i]!;
    const at = { u: from.u + (to.u - from.u) * share, v: from.v + (to.v - from.v) * share };
    return yard.ground(at, Math.sin(share * Math.PI) * 1.1);
  };

  /** The piece in the hand at the bins, waiting for its bin. */
  const sorting = (): number | null =>
    yard.free() && atBins(yard.where()) ? nextToSort(work) : null;
  /** The right bin of this piece, once the player needs help. */
  const hinted = (piece: number): number | null => {
    const { bin } = THINGS[LITTER[piece]!.kind];
    return missed === piece || yard.idleS() > HELP_AFTER_S
      ? BINS.findIndex(({ id }) => id === bin)
      : null;
  };

  const throwInto = (piece: number, index: number): void => {
    const bin = BINS[index];
    if (!bin) return;
    const { kind } = LITTER[piece]!;
    const mouth = yard.ground(binSpot(bin.id), BIN_UP_M);
    yard.worked();
    yard.fly(kind, yard.hand().clone(), mouth);
    if (!sortInto(work, piece, bin.id)) {
      yard.fly(kind, mouth, null, FLY_S);
      yard.note(196, FLY_S);
      if (missed !== piece) mistakes++;
      missed = piece;
      yard.say('');
      return;
    }
    missed = null;
    sorted++;
    yard.spark(mouth, FLY_S);
    [523, 784].forEach((hz, n) => yard.note(hz, FLY_S + n * 0.09));
    yard.say(`✅ ${THINGS[kind].why}`);
    if (!inBag(work) && !workDone(work)) yard.ask(QUESTIONS);
  };

  /** Litter within reach into the bag. */
  const collect = (from: Spot): void => {
    // In the air it is out of reach.
    const reachable = hop ? spots.map((at, i) => (i === sack ? { u: 99, v: 99 } : at)) : spots;
    const before = inBag(work);
    const reachM = yard.idleS() > HELP_AFTER_S ? HELP_REACH_M : REACH_M;
    pickUp(work, from, reachable, reachM).forEach((i, n) => {
      const at = yard.ground(spots[i]!, 0.1);
      yard.worked();
      yard.fly(LITTER[i]!.kind, at, null);
      yard.spark(at);
      yard.note(NOTES[Math.min(before + n, NOTES.length - 1)]!, n * 0.06);
    });
  };

  return {
    idler: 'Не прибираєш',
    start(given) {
      yard = given;
    },
    step(dt) {
      timeS += dt;
      const from = yard.where();
      if (yard.free()) {
        blow(dt, from);
        collect(from);
      }
      const atWork = sorting() !== null;
      if (atWork && !facing) yard.s.input.setLook(yawOf(0, 1), -0.25);
      facing = atWork || (facing && atBins(from));
    },
    draw(show, over) {
      work.forEach((where, i) => {
        if (where !== Place.Ground) return;
        const at = lying(i);
        if (i !== sack) show('dirt', at, i * 2);
        show(LITTER[i]!.kind, at, i * 1.3 + (i === sack && hop ? timeS * 9 : 0));
      });
      for (const { id } of BINS) show(`bin-${id}`, yard.ground(binSpot(id)));
      if (!over) show(`bag${Math.min(BAG_HOLDS, inBag(work))}`, yard.hand());
    },
    goal() {
      const piece = sorting();
      if (piece !== null) {
        const hint = hinted(piece);
        return hint === null ? null : { at: binSpot(BINS[hint]!.id), up: BIN_ARROW_M };
      }
      const at = goal(work, yard.where(), spots);
      return at && { at, up: at === BIN ? BIN_ARROW_M : ARROW_M };
    },
    done: () => workDone(work),
    asked() {
      const piece = sorting();
      if (piece === null) return null;
      const { name, icon, why } = THINGS[LITTER[piece]!.kind];
      const note = missed === piece ? `Не туди! ${why}` : '';
      return { icon, title: name, note, options: BINS, hint: hinted(piece) };
    },
    answer(index) {
      const piece = sorting();
      if (piece !== null) throwInto(piece, index);
    },
    caption() {
      if (sorting() !== null) return 'Сортуй: що в який бак?';
      if (bagFull(work)) return 'Мішок повний! Неси до баків';
      if (inBag(work) > 0 && onGround(work) === 0) return 'Усе зібрано! Неси до баків';
      if (yard.idleS() > HELP_AFTER_S) return 'Іди до зеленої стрілки';
      return sorted ? 'Збирай далі!' : 'Підійди до сміття — воно саме стрибне в мішок';
    },
    praise: () =>
      sorted === work.length && mistakes === 0
        ? 'Двір чистий, і жодної помилки! Справу закрито 🏆'
        : 'Двір чистий! Справу закрито 🎉',
    progress() {
      const bag = inBag(work);
      return {
        icon: '🧹',
        all: work.length,
        done: work.length - onGround(work) - bag,
        note: `· мішок ${'●'.repeat(bag)}${'○'.repeat(BAG_HOLDS - bag)}`,
      };
    },
    places: () => LITTER.slice(0, work.length),
  };
}
