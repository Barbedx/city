// The stages of a detention and how long each lasts. Pure; time passes only with the game's steps,
// so a hidden tab serves nothing.
import { createWork, fineFor, packWork, parseWork, workLeft, type Work } from './community-work';
import { createStones, packStones, parseStones, stonesLeft, type Stones } from './stones';

export const PHASES = [
  'cuff',
  'escort',
  'board',
  'drive',
  'unload',
  'walkIn',
  'desk',
  'process',
  'choice',
  'lead',
  'cell',
  'open',
  'done',
] as const;
/** The other way out of the choice: work in the yard. */
export const WORK_PHASES = ['work', 'closed'] as const;
export type Phase = (typeof PHASES)[number] | (typeof WORK_PHASES)[number];

/** Time behind bars, s. */
export const SENTENCE_S = 60;
export const BOARD_S = 2.86;
export const UNLOAD_S = 2.54;
/** Who does not choose goes to the cell after this long, s. */
const CHOICE_S = 30;
/** What is left of the cell is never shorter, s. */
const SHORTEST_S = 10;
/** Least and longest time of a stage, s. It ends early when the scene reports it is finished. */
const LIMITS: Record<Phase, readonly [number, number]> = {
  cuff: [3, 3],
  escort: [1, 8],
  board: [BOARD_S, BOARD_S],
  drive: [3, 50],
  unload: [UNLOAD_S, UNLOAD_S],
  walkIn: [1.5, 14],
  desk: [4, 4],
  process: [11, 11],
  choice: [0, CHOICE_S],
  lead: [1.5, 18],
  cell: [SENTENCE_S, SENTENCE_S],
  // Long enough to walk out through the whole house.
  open: [1.5, 90],
  // The yard itself says when: it is clean, or nobody works.
  work: [0, Infinity],
  closed: [4, 4],
  done: [Infinity, Infinity],
};

export interface Detention {
  phase: Phase;
  /** Time spent in the stage, s. */
  timeS: number;
  /** Time behind bars for whoever chooses the cell, s. */
  sentenceS: number;
  /** The two works for whoever chooses one: litter to sort, or boulders to break. */
  work: Work;
  stones: Stones;
  /** The money for whoever pays instead, ₴. */
  fine: number;
  choice: Choice | null;
}
export type Choice = 'cell' | 'work' | 'stones' | 'fine';

/** Who has done a part of the work has less to sit. */
const sentenceFor = (work: Work, stones: Stones): number =>
  Math.max(SHORTEST_S, Math.round(SENTENCE_S * Math.min(workLeft(work), stonesLeft(stones))));

export const beginDetention = (
  work = createWork(8),
  fine = fineFor(1, false),
  stones = createStones(4),
): Detention => ({
  phase: 'cuff',
  timeS: 0,
  sentenceS: sentenceFor(work, stones),
  work,
  stones,
  fine,
  choice: null,
});

/** Back in the cell after a reload, with this much still to serve. */
export function resumeDetention(leftS: number): Detention {
  const left = Math.min(SENTENCE_S, Math.max(1, leftS));
  return { ...beginDetention(), phase: 'cell', timeS: SENTENCE_S - left };
}

export const sentenceLeft = ({ phase, timeS, sentenceS }: Detention): number => {
  if (phase === 'cell') return Math.max(0, sentenceS - timeS);
  return phase === 'open' || phase === 'done' || phase === 'closed' ? 0 : sentenceS;
};

/** What a reload needs; null once nothing is left to serve. */
export function packDetention(detention: Detention, offer = true): string | null {
  const { phase, work, stones, fine, choice } = detention;
  const left = Math.ceil(sentenceLeft(detention));
  if (left <= 0) return null;
  if (phase === 'cell' || phase === 'lead' || !offer) return String(left);
  return JSON.stringify({
    yard: phase === 'work' ? choice : null,
    fine,
    work: packWork(work),
    stones: packStones(stones),
  });
}

/** The stage a reload comes back to: the cell, the work, or the choice when it was not made yet. */
export function unpackDetention(text: string | null): Detention | null {
  if (!text) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value === 'number') return value > 0 ? resumeDetention(value) : null;
  const { yard, fine, ...saved } = (value ?? {}) as Record<string, unknown>;
  const work = parseWork(saved.work);
  const stones = parseStones(saved.stones);
  if (!work || !stones) return null;
  const price = typeof fine === 'number' && fine > 0 ? fine : undefined;
  const detention = beginDetention(work, price, stones);
  return yard === 'work' || yard === 'stones'
    ? { ...detention, phase: 'work', choice: yard }
    : { ...detention, phase: 'choice' };
}

/** The stage after this one. */
function following({ phase, choice }: Detention, pickup: boolean, offer: boolean): Phase {
  // A fully blocked street has no safe spot to stage the vehicle. Cut to
  // reception at the end of the arrest. The sentence stays unchanged.
  if (phase === 'cuff' && !pickup) return 'desk';
  if (phase === 'process' && !offer) return 'lead';
  if (phase === 'choice' && (choice === 'work' || choice === 'stones')) return 'work';
  if (phase === 'choice' && choice === 'fine') return 'done';
  // Whoever stands about in the yard sits the rest after all.
  if (phase === 'work') return choice === 'cell' ? 'cell' : 'closed';
  if (phase === 'closed') return 'done';
  return PHASES[PHASES.indexOf(phase) + 1]!;
}

/**
 * One step; `finished` says the scene of the stage is over. Without `offer` there is only the cell.
 * True when a new stage began.
 */
export function stepDetention(
  detention: Detention,
  dt: number,
  finished: boolean,
  pickup = true,
  offer = true,
): boolean {
  if (detention.phase === 'done') return false;
  detention.timeS += Math.max(0, dt);
  const { phase, sentenceS } = detention;
  const [least, most] = phase === 'cell' ? [sentenceS, sentenceS] : LIMITS[phase];
  if (detention.timeS < most && !(finished && detention.timeS >= least)) return false;
  detention.phase = following(detention, pickup, offer);
  if (phase === 'work') detention.sentenceS = sentenceFor(detention.work, detention.stones);
  detention.timeS = 0;
  return true;
}
