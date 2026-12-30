import { describe, expect, test } from 'bun:test';
import {
  atBins,
  BAG_HOLDS,
  bagFull,
  BIN,
  binSpot,
  createWork,
  ESCAPE_STARS,
  fineFor,
  goal,
  inBag,
  inYard,
  LITTER,
  nextToSort,
  onGround,
  packWork,
  parseWork,
  pickUp,
  piecesFor,
  REACH_M,
  SACK_HOPS,
  sortInto,
  WORK_STAND,
  workAfter,
  workDone,
  workLeft,
  type Spot,
  type Work,
} from '../../src/police/community-work';
import {
  beginDetention,
  packDetention,
  SENTENCE_S,
  sentenceLeft,
  stepDetention,
  unpackDetention,
  type Detention,
} from '../../src/police/detention';
import { BINS, QUESTIONS, STONE_QUESTIONS, THINGS } from '../../src/police/litter';
import {
  BLOWS,
  createStones,
  nearestStone,
  parseStones,
  packStones,
  STONE_HALF_M,
  STONES,
  stonesAfter,
  stonesDone,
  stonesFor,
  stonesLeft,
} from '../../src/police/stones';
import { WALK_SPEED_MPS } from '../../src/drive/onfoot';
import { SHAPES } from '../../src/render/holiday-shapes';
import { PARKED } from '../../src/site/police/outdoor';
import { STREET } from '../../src/site/police/plan';

/** Sorts the whole bag as it should be. */
function sortBag(work: Work): void {
  for (let i = nextToSort(work); i !== null; i = nextToSort(work))
    if (!sortInto(work, i, THINGS[LITTER[i]!.kind].bin)) throw new Error('stuck');
}
/** Follows the arrow until so many pieces are in the bins; returns the metres walked. */
function clean(work: Work, pieces = work.length): number {
  let at: Spot = WORK_STAND;
  let metres = 0;
  while (work.length - onGround(work) - inBag(work) < pieces) {
    const to = goal(work, at, LITTER)!;
    metres += Math.hypot(to.u - at.u, to.v - at.v);
    at = to;
    if (atBins(at)) sortBag(work);
    else if (!pickUp(work, at, LITTER).length) throw new Error('stuck');
  }
  return metres;
}
const chosen = (pieces: number, choice: Detention['choice'] = 'work'): Detention => ({
  ...beginDetention(createWork(pieces)),
  phase: 'choice',
  choice,
});
/** Every stage until the end. */
function stages(detention: Detention, offer = true): string[] {
  const seen: string[] = [detention.phase];
  while (detention.phase !== 'done')
    if (stepDetention(detention, 0.5, true, true, offer)) seen.push(detention.phase);
  return seen;
}

describe('cleaning the yard', () => {
  test('more stars mean more litter and a higher fine; giving up counts a star less', () => {
    const stars = [0, 1, 2, 3, 4, 5];
    expect(stars.map(n => piecesFor(n, false))).toEqual([8, 8, 8, 12, 16, 16]);
    expect(stars.map(n => fineFor(n, false))).toEqual([50, 50, 100, 200, 300, 400]);
    expect([1, 3, 5].map(n => piecesFor(n, true))).toEqual([8, 8, 16]);
    expect([1, 3, 5].map(n => fineFor(n, true))).toEqual([50, 100, 300]);
  });

  test('the arrow leads through every mess to a clean yard in about a minute', () => {
    for (const pieces of [8, 12, 16]) {
      const work = createWork(pieces);
      expect(clean(work) / WALK_SPEED_MPS).toBeLessThan(45);
      expect(workDone(work)).toBe(true);
      expect(workLeft(work)).toBe(0);
      expect(goal(work, WORK_STAND, LITTER)).toBeNull();
    }
  });

  test('a full bag takes nothing more and goes to the bins', () => {
    const work = createWork(8);
    LITTER.slice(0, BAG_HOLDS).forEach(at => pickUp(work, at, LITTER));
    expect(bagFull(work)).toBe(true);
    expect(pickUp(work, LITTER[6]!, LITTER)).toEqual([]);
    expect(goal(work, LITTER[6]!, LITTER)).toBe(BIN);
    expect(atBins(WORK_STAND)).toBe(false);
    expect(atBins(BIN)).toBe(true);
    sortBag(work);
    expect(workLeft(work)).toBe(0.5);
  });

  test('a wrong bin gives the piece back and costs nothing', () => {
    const work = createWork(8);
    pickUp(work, LITTER[0]!, LITTER);
    const before = [...work];
    for (const { id } of BINS) if (id !== 'plastic') expect(sortInto(work, 0, id)).toBe(false);
    expect(work).toEqual(before);
    expect(sortInto(work, 0, 'plastic')).toBe(true);
    expect(nextToSort(work)).toBeNull();
    // What is not in the bag cannot be sorted.
    expect(sortInto(work, 1, 'paper')).toBe(false);
  });

  test('every bin is needed, every piece lies there once and is explained', () => {
    expect(new Set(LITTER.map(({ kind }) => kind)).size).toBe(LITTER.length);
    const small = LITTER.slice(0, 8).map(({ kind }) => THINGS[kind].bin);
    for (const { id } of BINS) expect(small).toContain(id);
    for (const { why, name } of Object.values(THINGS)) {
      expect(why.length).toBeLessThan(90);
      expect(name.length).toBeLessThan(42);
    }
    for (const { answers, right } of [...QUESTIONS, ...STONE_QUESTIONS])
      expect(answers[right]).toBeDefined();
  });

  test('every piece lies in the yard, apart from the others, the cars and the door', () => {
    const spots = [...LITTER, ...SACK_HOPS, ...BINS.map(({ id }) => binSpot(id)), WORK_STAND];
    for (const { u, v } of spots) {
      expect(inYard(u, v)).toBe(true);
      for (const car of PARKED)
        expect(Math.abs(u - car.u) > 0.95 + 0.4 || Math.abs(v - car.v) > 2.3 + 0.4).toBe(true);
      expect(Math.hypot(u - STREET.u, v - STREET.v)).toBeGreaterThan(REACH_M);
    }
    spots.forEach((a, i) =>
      spots.slice(i + 1).forEach(b => {
        expect(Math.hypot(a.u - b.u, a.v - b.v)).toBeGreaterThan(0.8);
      }),
    );
    // Nothing falls into the bag before the player has moved.
    expect(pickUp(createWork(16), WORK_STAND, LITTER)).toEqual([]);
    expect(inYard(10, -14)).toBe(false);
  });

  test('everything has a shape to draw', () => {
    const bags = Array.from({ length: BAG_HOLDS + 1 }, (_, i) => `bag${i}`);
    const bins = BINS.map(({ id }) => `bin-${id}`);
    const names = [...LITTER.map(({ kind }) => kind), ...bags];
    const stones = Array.from({ length: BLOWS }, (_, i) => `stone${i}`);
    for (const name of [
      ...names,
      ...bins,
      ...stones,
      'gravel',
      'chip',
      'pick',
      'dirt',
      'spark',
      'arrowDown',
    ])
      expect(SHAPES[name]).toBeDefined();
  });
});

describe('breaking stones', () => {
  test('more stars mean more boulders, and every blow counts', () => {
    expect([1, 2, 3, 4, 5].map(n => stonesFor(n, false))).toEqual([4, 4, 5, 6, 6]);
    const stones = createStones(4);
    expect(nearestStone(stones, STONES[2]!)).toEqual({ index: 2, metres: 0 });
    stones[2] = 0;
    expect(nearestStone(stones, STONES[2]!)!.index).not.toBe(2);
    expect(stonesLeft(stones)).toBe(0.75);
    stones.fill(0);
    expect(stonesDone(stones)).toBe(true);
    expect(nearestStone(stones, STONES[2]!)).toBeNull();
  });

  test('the boulders leave room to walk between them, the cars, the door and the fence', () => {
    for (const [i, { u, v }] of STONES.entries()) {
      expect(u < 20.2 && v > -8.4 && v < -2.4).toBe(true);
      for (const car of PARKED)
        expect(Math.abs(u - car.u) > 0.95 + 1.2 || Math.abs(v - car.v) > 2.3 + 1.2).toBe(true);
      for (const other of [...STONES.slice(i + 1), STREET, WORK_STAND])
        expect(Math.hypot(u - other.u, v - other.v)).toBeGreaterThan(2 * STONE_HALF_M + 1);
    }
  });

  test('a reload and a new arrest keep the finished part', () => {
    const detention: Detention = { ...chosen(8, 'stones'), phase: 'work' };
    detention.stones = [0, 0, 2, 4];
    const back = unpackDetention(packDetention(detention))!;
    expect([back.phase, back.choice, back.stones]).toEqual(['work', 'stones', [0, 0, 2, 4]]);
    expect(back.sentenceS).toBe(Math.round(SENTENCE_S * (6 / 16)));
    expect(stonesAfter([0, 0, 2, 4], ESCAPE_STARS, false)).toEqual([0, 0, 2, 4]);
    expect(stonesAfter([0, 0, 2, 4], 4, false)).toEqual(createStones(6));
    for (const text of ['0000', '444', '4445x', '5444', 4444]) expect(parseStones(text)).toBeNull();
    expect(parseStones(packStones([4, 0, 1, 4]))).toEqual([4, 0, 1, 4]);
  });
});

describe('the choice', () => {
  test('work leads to the closed case and past the cell', () => {
    expect(stages(chosen(8))).toEqual(['choice', 'work', 'closed', 'done']);
  });

  test('stones lead there too', () => {
    expect(stages(chosen(8, 'stones'))).toEqual(['choice', 'work', 'closed', 'done']);
  });

  test('a fine lets the player go at once', () => {
    expect(stages(chosen(8, 'fine'))).toEqual(['choice', 'done']);
  });

  test('whoever does not answer gets the cell as before', () => {
    const detention = chosen(16, null);
    while (detention.phase === 'choice') stepDetention(detention, 0.5, false);
    expect(detention.phase).toBe('lead');
    expect(sentenceLeft(detention)).toBe(SENTENCE_S);
  });

  test('time alone never closes the case; standing about ends in the cell for the rest', () => {
    const detention: Detention = { ...chosen(8), phase: 'work' };
    for (let i = 0; i < 2000; i++) stepDetention(detention, 0.5, false);
    expect(detention.phase).toBe('work');
    clean(detention.work, 4);
    detention.choice = 'cell';
    stepDetention(detention, 0.5, true);
    expect(detention.phase).toBe('cell');
    expect(sentenceLeft(detention)).toBe(SENTENCE_S / 2);
  });

  test('switched off, a detention is what it was: past the choice to the cell', () => {
    const seen = stages({ ...beginDetention(), phase: 'process' }, false);
    expect(seen).toEqual(['process', 'lead', 'cell', 'open', 'done']);
    expect(packDetention({ ...beginDetention(), phase: 'process' }, false)).toBe('60');
  });
});

describe('a reload', () => {
  const again = (detention: Detention): Detention | null =>
    unpackDetention(packDetention(detention));

  test('before the choice comes back to the choice with the same offer', () => {
    for (const phase of ['cuff', 'drive', 'process', 'choice'] as const) {
      const back = again({ ...beginDetention(createWork(12), 200), phase });
      expect([back?.phase, back?.work.length, back?.fine, back?.choice]).toEqual([
        'choice',
        12,
        200,
        null,
      ]);
    }
  });

  test('in the cell keeps the rest of the sentence, also one stored by an older version', () => {
    const back = again({ ...beginDetention(), phase: 'cell', timeS: 20 })!;
    expect([back.phase, sentenceLeft(back)]).toEqual(['cell', 40]);
    expect(sentenceLeft(unpackDetention('25')!)).toBe(25);
  });

  test('in the yard keeps the clean part and the bag', () => {
    const detention: Detention = { ...chosen(12), phase: 'work', timeS: 30 };
    clean(detention.work, 4);
    pickUp(detention.work, LITTER[detention.work.indexOf(0)]!, LITTER);
    const back = again(detention)!;
    expect([back.phase, inBag(back.work)]).toEqual(['work', 1]);
    expect(back.work).toEqual(detention.work);
  });

  test('after the end leaves nothing', () => {
    for (const phase of ['open', 'closed', 'done'] as const)
      expect(packDetention({ ...beginDetention(), phase })).toBeNull();
  });

  test('a broken store is no detention', () => {
    for (const text of [null, '', '0', 'x', '{}', 'null', '[]', '{"work":"012"}'])
      expect(unpackDetention(text)).toBeNull();
    // All in the bin, and more in the bag than it holds.
    expect(parseWork('22222222')).toBeNull();
    expect(parseWork('11111111')).toBeNull();
  });
});

describe('who runs from the work', () => {
  const half = createWork(8);
  clean(half, 4);
  pickUp(half, LITTER[half.indexOf(0)]!, LITTER);

  test('does only the rest after the next arrest, or sits only that share', () => {
    const work = workAfter(half, ESCAPE_STARS, false);
    // What was in the bag lies there again.
    expect([onGround(work), inBag(work)]).toEqual([4, 0]);
    expect(beginDetention(work).sentenceS).toBe(SENTENCE_S / 2);
    expect(parseWork(packWork(work))).toEqual(work);
  });

  test('starts anew after new trouble', () => {
    expect(workAfter(half, 4, false)).toEqual(createWork(16));
    expect(workAfter(null, 1, false)).toEqual(createWork(8));
  });
});
