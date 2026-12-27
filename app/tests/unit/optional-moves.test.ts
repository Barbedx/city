import { afterEach, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { configurePeopleAssetLoader } from '../../src/render/avatars/people-assets';
import { hasClip, parseClips } from '../../src/render/avatars/people-clips';
import { loadMoves } from '../../src/render/avatars/people-motion';

const file = (name: string) =>
  Bun.file(resolve(import.meta.dir, '../../public/people', name)).bytes();
afterEach(() => configurePeopleAssetLoader(null));

test('the station and the player wait for the same motion download', async () => {
  const rig = parseClips(await file('clips.bin'));
  const moves = await file('moves.bin');
  let finish!: (data: Uint8Array) => void;
  let loads = 0;
  configurePeopleAssetLoader(() => {
    loads++;
    return new Promise(resolve => {
      finish = resolve;
    });
  });
  const player = loadMoves(rig);
  const station = loadMoves(rig).then(() => hasClip(rig, 'sit_bench'));
  await Promise.resolve();
  finish(moves);
  await player;
  expect(await station).toBe(true);
  expect(loads).toBe(1);
});

test('a later visitor can retry a failed motion download', async () => {
  const rig = parseClips(await file('clips.bin'));
  let attempts = 0;
  configurePeopleAssetLoader(async name => {
    if (++attempts === 1) throw new Error('test interruption');
    return file(name);
  });
  await loadMoves(rig);
  expect(hasClip(rig, 'sit_bench')).toBe(false);
  await loadMoves(rig);
  expect(hasClip(rig, 'sit_bench')).toBe(true);
  expect(attempts).toBe(2);
});
