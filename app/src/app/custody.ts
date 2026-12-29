// A detention in the running game, from the handcuffs to the door of the station. The stages and
// their times are in police/detention.ts; meanwhile no car, no fight and no travel.
import {
  fineFor,
  forgiveWork,
  inBag,
  onGround,
  packWork,
  parseWork,
  workAfter,
  workDone,
} from '../police/community-work';
import {
  beginDetention,
  packDetention,
  resumeDetention,
  SENTENCE_S,
  sentenceLeft,
  stepDetention,
  unpackDetention,
  type Choice,
  type Detention,
  type Phase,
} from '../police/detention';
import { forgiveStones, packStones, parseStones, stonesAfter, stonesDone } from '../police/stones';
import { stationDoor, type StationSite } from '../site/police/site';
import { releasePointer } from '../input/pointer-lock';
import { createCustodyHud } from '../ui/custody-hud';
import { createInside, type Inside } from './custody-inside';
import { createCustodyScene, type CustodyScene, type EscortOfficer } from './custody-scene';
import { createYardWork, type YardWork } from './custody-work';
import { litterJob } from './yard-litter';
import { stonesJob } from './yard-stones';
import type { Driving } from './driving';
import { tabStorage } from './restart';
import type { Session } from './session';
import { leaveSite } from './sites';
import { travelTo } from './travel';

/** What is still to serve, so that a reload does not end or break a detention. */
const KEY = 'bell.detention';
/** The rest of the work somebody has run from, so that a reload keeps it beside the open case. */
const OWED_KEY = 'bell.owed';
/** After a reload the town is drawn this long before the walls hide it: bodies take its light. */
const SETTLE_S = 5;
/** The stages that happen inside the station. */
const HOUSE: readonly Phase[] = ['desk', 'process', 'choice', 'lead', 'cell', 'open'];
/** The stages in the yard. */
const YARD: readonly Phase[] = ['work', 'closed'];

const CAPTIONS: Partial<Record<Phase, string>> = {
  cuff: 'Тебе затримано',
  escort: 'Конвой до патрульного авто',
  board: 'Посадка в авто',
  drive: 'Їдемо до відділку',
  unload: 'Біля відділку',
  walkIn: 'Прямуємо до входу',
  desk: 'Реєстрація у відділку',
  process: 'Оформлення',
  lead: 'До камери',
  open: 'Вихід через головні двері',
};

type Owed = Pick<Detention, 'work' | 'stones'>;

function parseOwed(text: string | null): Owed | null {
  try {
    const saved = JSON.parse(text ?? 'null') as Record<string, unknown> | null;
    const work = parseWork(saved?.work);
    const stones = parseStones(saved?.stones);
    return work && stones && { work, stones };
  } catch {
    return null;
  }
}

/**
 * Where a detention begins: in the town, in the station a chase has led into, or there with an open
 * case and nobody behind the player.
 */
export type Arrival = 'street' | 'station' | 'willing';

export interface Custody {
  active(): boolean;
  inCell(): boolean;
  phase(): Phase | null;
  leftS(): number;
  /** `stars` as they were at the arrest; `gaveUp`: the player surrendered. */
  begin(stars: number, gaveUp: boolean, officer?: EscortOfficer, from?: Arrival): boolean;
  /** A part of a work the player has run from is still to do. */
  owes(): boolean;
  /** True when the player has run from the work. */
  update(dt: number): boolean;
  /** The player was knocked out and wakes up elsewhere. */
  knockedOut(): void;
  /** Lets the player go at once. */
  release(): void;
}

export function createCustody(s: Session, driving: () => Driving): Custody {
  let detention: Detention | null = null;
  let scene: CustodyScene | null = null;
  let inside: Inside | null = null;
  let yard: YardWork | null = null;
  let knocked = false;
  let cuffed = true;
  let saved: string | null = null;
  let settledS = 0;
  const storage = tabStorage();
  /** What is left of the work the player has run from. */
  let owed = parseOwed(storage?.getItem(OWED_KEY) ?? null);
  const owe = (rest: Owed | null): void => {
    owed = rest;
    try {
      if (rest) {
        const work = packWork(rest.work);
        storage?.setItem(OWED_KEY, JSON.stringify({ work, stones: packStones(rest.stones) }));
      } else storage?.removeItem(OWED_KEY);
    } catch {
      // Without storage a reload forgets how much was done.
    }
  };
  let resume = s.params.mode === 'drive' ? unpackDetention(storage?.getItem(KEY) ?? null) : null;

  const inCell = (): boolean =>
    (detention?.phase === 'cell' || detention?.phase === 'open') && !!inside?.inside();
  const act = (what: 'sit' | 'lie' | 'eat'): void => {
    if (inCell()) inside![what]();
  };
  const skip = () => {
    if (detention?.phase === 'drive' && !s.keyboardOwned()) scene?.skipRide();
  };
  const choose = (what: Choice): void => {
    if (detention?.phase !== 'choice' || detention.choice || s.keyboardOwned()) return;
    if (what === 'fine') {
      const { fine } = detention;
      if (!s.economy || s.economy.money() < fine) return;
      s.economy.fine(fine);
      s.economy.say(`Штраф сплачено: −${fine} ₴. Можеш іти`);
      owe(null);
    }
    detention.choice = what;
  };
  const hud = createCustodyHud({
    choose,
    answer: index => yard?.answer(index),
    skip,
    sit: () => act('sit'),
    lie: () => act('lie'),
    eat: () => act('eat'),
    emotes: () => {
      inside?.rise();
      s.emotes?.toggle();
    },
  });
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || s.keyboardOwned()) return;
    if (event.code === 'KeyK' && detention?.phase === 'drive') {
      event.preventDefault();
      skip();
      return;
    }
    if (event.code === 'Digit1' || event.code === 'Numpad1') choose('cell');
    else if (event.code === 'Digit2' || event.code === 'Numpad2') choose('work');
    else if (event.code === 'Digit3' || event.code === 'Numpad3') choose('stones');
    else if (event.code === 'Digit4' || event.code === 'Numpad4') choose('fine');
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(event.code);
    if (digit) yard?.answer(Number(digit[1]) - 1);
    if (event.code === 'KeyF') yard?.strike();
    if (!inCell()) return;
    if (event.code === 'KeyZ') act('sit');
    else if (event.code === 'KeyX') act('lie');
    else if (event.code === 'KeyF') act('eat');
    else if (event.code === 'KeyE') inside!.rise();
  };
  // Before the emotes panel, which must find the player standing.
  addEventListener('keydown', onKeyDown, true);
  s.onDispose(() => {
    removeEventListener('keydown', onKeyDown, true);
    hud.dispose();
  });

  const remember = (): void => {
    if (!detention) return;
    const rest = packDetention(detention, s.scenarios.communityWork);
    if (rest === saved) return;
    saved = rest;
    try {
      if (rest) storage?.setItem(KEY, rest);
      else storage?.removeItem(KEY);
    } catch {
      // Without storage a reload ends the detention.
    }
  };

  /** Whatever the player was doing ends. */
  const takeOver = (): void => {
    leaveSite(s);
    s.stage?.skip();
    s.emotes?.stop();
    s.playerCamera.standUp();
    s.playerCamera.body.stop();
    if (s.driveActive) driving().eject();
    s.friends?.passenger?.leave();
    s.pedestrians?.calm();
    s.playerCamera.borrow('third');
    s.stage = { step: () => undefined, skip: () => undefined };
    s.station?.load();
    saved = null;
  };

  /** The town's part ends and the player stands in the house; false while it is not built. */
  const enterHouse = (station: StationSite): boolean => {
    inside ??= createInside(s, {
      station,
      blink: hud.blink,
      cuffed: () => cuffed,
      feed: food => s.economy?.feed(food),
    });
    if (inside.inside()) return true;
    station.load();
    if (!station.loaded) return false;
    scene?.dispose();
    scene = null;
    hud.blink();
    const door = stationDoor();
    s.walker!.place(door.x, door.z, door.yaw);
    return inside.enter();
  };

  const release = (): void => {
    if (!detention && !resume) return;
    const outside = yard !== null;
    resume = null;
    detention = null;
    yard?.dispose();
    yard = null;
    knocked = false;
    scene?.dispose();
    scene = null;
    s.stage = null;
    if (inside?.inside()) hud.blink();
    inside?.leave();
    inside = null;
    s.emotes?.stop();
    s.playerCamera.standUp();
    s.playerCamera.body.stop();
    s.playerCamera.body.cuff(false);
    s.playerCamera.borrow(null);
    // To the nearest free spot by the station door.
    if (!outside) void travelTo(s, stationDoor());
    hud.caption(null);
    hud.countdown(null);
    hud.choice(null);
    hud.work(null);
    hud.ask(null);
    hud.dinner(false);
    try {
      storage?.removeItem(KEY);
    } catch {
      // Nothing was stored.
    }
  };

  const show = (): void => {
    if (!detention) return;
    const { phase } = detention;
    const words = YARD.includes(phase) ? yard?.caption() : inside?.caption();
    hud.caption(words ?? CAPTIONS[phase] ?? null, phase);
    const { work, stones, sentenceS, fine } = detention;
    const money = s.economy?.money() ?? 0;
    hud.choice(
      phase === 'choice'
        ? {
            cellS: sentenceS,
            litter: onGround(work) + inBag(work),
            stones: stones.filter(left => left > 0).length,
            fine,
            money,
          }
        : null,
    );
    hud.work(YARD.includes(phase) ? (yard?.progress() ?? null) : null);
    hud.ask((phase === 'work' && yard?.asked()) || null);
    hud.countdown(phase === 'cell' || phase === 'open' ? sentenceLeft(detention) : null);
    hud.dinner(inside?.dinner() ?? false);
  };

  /** Out of the house, or straight here after a reload. */
  const enterYard = ({ choice, work, stones }: Detention): YardWork => {
    if (yard) return yard;
    hud.blink();
    inside?.leave();
    inside = null;
    s.stage = null;
    s.playerCamera.body.cuff(false);
    yard = createYardWork(s, choice === 'stones' ? stonesJob(stones) : litterJob(work));
    return yard;
  };

  return {
    // A detention that waits for the town after a reload counts too.
    active: () => detention !== null || resume !== null,
    inCell,
    phase: () => detention?.phase ?? null,
    leftS: () => (detention ? sentenceLeft(detention) : 0),
    knockedOut() {
      // Also while the town of a reload is not ready: the yard comes later then.
      knocked = detention !== null || resume !== null;
    },
    owes: () => owed !== null,
    begin(stars, gaveUp, officer, from = 'street') {
      if (detention || resume || !s.walker || s.heliActive || s.editor || !s.walk) return false;
      takeOver();
      cuffed = from !== 'willing';
      s.playerCamera.body.cuff(cuffed);
      // Once for a case: whoever has run from the work since does all of the rest.
      const spared = from === 'willing' && !owed;
      const mild = gaveUp || spared;
      const work = workAfter(owed?.work ?? null, stars, mild);
      const stones = stonesAfter(owed?.stones ?? null, stars, mild);
      detention = spared
        ? beginDetention(forgiveWork(work), fineFor(stars, mild), forgiveStones(stones))
        : beginDetention(work, fineFor(stars, mild), stones);
      if (from !== 'street') detention.phase = 'desk';
      else scene = createCustodyScene(s, hud.blink, officer);
      remember();
      show();
      return true;
    },
    update(dt) {
      if (dt <= 0 || document.hidden || s.keyboardOwned('emotes')) return false;
      if (resume && !detention) {
        const station = s.station;
        if (!station || !s.walker || !s.collision || !s.current || !s.pedestrians) return false;
        if (settledS === 0) {
          takeOver();
          // The light round the station has to be there before the town is paused.
          const door = stationDoor();
          s.walker.place(door.x, door.z, door.yaw);
          s.snapToWalker();
          s.refreshStreaming();
        }
        settledS += dt;
        if (settledS < SETTLE_S) return false;
        const yardNext = s.scenarios.communityWork && YARD.includes(resume.phase);
        if (!yardNext && !enterHouse(station)) return false;
        // Only the cell is left when the choice was switched off meanwhile.
        detention =
          s.scenarios.communityWork || resume.phase === 'cell'
            ? resume
            : resumeDetention(SENTENCE_S);
        resume = null;
      }
      if (!detention) return false;
      const { phase } = detention;
      // The start car may arrive late after a reload.
      if (s.driveActive) driving().eject();
      let finished: boolean;
      let passed = dt;
      if (HOUSE.includes(phase)) {
        // A house that will not load lets the player go.
        if (!s.station || !enterHouse(s.station)) finished = false;
        else {
          // The player walks about only once the officers have nothing more to lead to.
          s.stage = phase === 'cell' || phase === 'open' ? null : s.stage;
          finished = inside!.step(phase, dt);
          if (phase === 'open') finished = inside!.walkedOut();
          if (phase === 'choice') {
            if (!s.scenarios.communityWork) detention.choice = 'cell';
            finished = detention.choice !== null;
          }
        }
      } else if (YARD.includes(phase)) {
        const work = enterYard(detention);
        // Awake elsewhere: as from the cell, a knockout is no way out of the work.
        if (knocked && !s.impacts.kind()) {
          knocked = false;
          if (phase === 'work') {
            hud.blink();
            work.stand();
          }
        }
        finished = work.step(dt) && phase === 'work';
        // Nothing done for too long, or the work was switched off meanwhile.
        if (phase === 'work' && (work.idle() || !s.scenarios.communityWork)) {
          detention.choice = 'cell';
          finished = true;
        }
        const away = work.away();
        // Outside the gate the clock of the work stands still, the other one runs. A closed case
        // holds nobody: it waits only for somebody who has fallen to get up.
        if ((phase === 'work' && away !== null) || s.impacts.kind()) passed = 0;
        if (away === 0 && phase === 'work') {
          const { work: litter, stones } = detention;
          owe(workDone(litter) || stonesDone(stones) ? null : { work: litter, stones });
          release();
          return true;
        }
      } else finished = scene?.step(phase, dt) ?? false;
      if (stepDetention(detention, passed, finished, scene?.available, s.scenarios.communityWork)) {
        const next: Phase = detention.phase;
        if (next === 'done') {
          release();
          return false;
        }
        if (next === 'choice') releasePointer();
        if (next === 'closed') yard?.cheer();
        if (next === 'cell' && yard) {
          yard.dispose();
          yard = null;
        }
        if (next === 'closed' || next === 'open') owe(null);
        if (!HOUSE.includes(next) && !YARD.includes(next)) scene?.enter(next);
      }
      remember();
      show();
      return false;
    },
    release,
  };
}
