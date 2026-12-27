import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import type { Voice } from '../../src/audio/synth';
import { createPoliceSound, shotMix } from '../../src/audio/police-sound';
import { createAudioEngine } from '../../src/audio/engine';

const ear = { x: 200, z: 38 },
  right = [1, 0, 0],
  from = { x: 210, z: 38 };

test('a report stays on its side of the screen and loses brightness in the car and at distance', () => {
  const near = shotMix(from, ear, right, false);
  const inside = shotMix(from, ear, right, true);
  const far = shotMix({ x: 231, z: 38 }, ear, right, false);
  const behind = shotMix(from, ear, [0, 0, -1], false);
  expect(near.pan).toBeGreaterThan(0.6);
  expect(near.pan).toBeLessThan(1);
  expect(shotMix(from, ear, [-1, 0, 0], false).pan).toBe(-near.pan);
  expect(behind.pan).toBe(0);
  expect(shotMix(ear, ear, right, false).pan).toBe(0);
  expect(shotMix(from, ear, undefined, false).pan).toBe(0);
  for (const other of [inside, far]) {
    expect(other.hz).toBeLessThan(near.hz);
    expect(other.gain).toBeLessThan(near.gain);
  }
});

test('both mono cues start within a frame, have headroom and decay before the splice', async () => {
  const data = await Bun.file(
    resolve(import.meta.dir, '../../public/assets/effects/patrol.wav'),
  ).arrayBuffer();
  const header = new DataView(data);
  expect(header.getUint32(0)).toBe(0x52494646);
  expect(header.getUint16(22, true)).toBe(1);
  expect(header.getUint32(24, true)).toBe(24000);
  const pcm = new Int16Array(data, 44);
  expect(pcm.length).toBe(2 * 18720);
  const a = pcm.subarray(0, pcm.length / 2),
    b = pcm.subarray(pcm.length / 2);
  expect(a.some((x, i) => Math.abs(x - b[i]!) > 1000)).toBe(true);
  for (const cue of [a, b]) {
    expect(cue.subarray(0, 400).some(x => Math.abs(x) > 1000)).toBe(true);
    expect(cue.every(x => Math.abs(x) < 30000)).toBe(true);
    expect(cue.subarray(-480).every(x => Math.abs(x) < 160)).toBe(true);
  }
});

function output() {
  const sample = { duration: 1.56 } as AudioBuffer;
  const started: { at: number; offset: number; length: number; rate: number }[] = [];
  const heard: string[] = [];
  let cold = 0,
    loads = 0,
    ready = false;
  const param = {
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  };
  const node = () => ({
    connect: (to: unknown) => to,
    frequency: { ...param },
    Q: { ...param },
    pan: { ...param },
    gain: { ...param },
    playbackRate: { ...param },
    buffer: null,
    start(at: number, offset: number, length: number) {
      if (this.buffer === sample)
        started.push({ at, offset, length, rate: this.playbackRate.value });
      else cold++;
    },
    stop() {},
  });
  const ctx = {
    sampleRate: 48000,
    createGain: node,
    createOscillator: node,
    createBufferSource: node,
    createBiquadFilter: node,
    createStereoPanner: node,
  } as unknown as AudioContext;
  const audio = {
    muted: false,
    volume: 1,
    sample() {
      loads++;
      return ready ? sample : undefined;
    },
    play: ({ sound }: { sound: string }, render?: (v: Voice) => void) => {
      heard.push(sound);
      render?.({ ctx, out: node() as unknown as AudioNode, t: 1.7, noise: {} as AudioBuffer });
      return true;
    },
  };
  const person = createPoliceSound(audio);
  return {
    audio,
    person,
    started,
    heard,
    counts: () => ({ loads, cold }),
    decode: () => {
      ready = true;
    },
  };
}

test('a slow load gives one immediate fallback and never replays it after decode', () => {
  const t = output();
  const fire = () => t.person.play('pistol', from, ear, right);
  t.person.prepare();
  expect(t.heard).toBeEmpty();
  fire();
  expect(t.heard).toEqual(['police-pistol']);
  expect(t.counts().cold).toBeGreaterThan(0);
  t.decode();
  t.person.prepare();
  const warmed = t.counts();
  expect(t.started).toBeEmpty();
  for (let i = 0; i < 4; i++) fire();
  expect(t.counts()).toEqual(warmed);
  expect(t.started.map(s => s.offset)).toEqual([0, 0.78, 0, 0.78]);
  expect(t.started.every(s => s.at === 1.7 && s.length === 0.78)).toBe(true);
  expect(new Set(t.started.map(s => s.rate)).size).toBe(4);
});

test('no pistol clip on quiet streets, for baton or taser, before a gesture or with sound off', () => {
  const t = output();
  for (const kind of ['baton', 'taser'] as const) t.person.play(kind, from, ear, right);
  t.audio.muted = true;
  t.person.play('pistol', from, ear);
  t.audio.muted = false;
  t.audio.volume = 0;
  t.person.play('pistol', from, ear);
  expect(t.heard).toEqual(['police-baton', 'police-taser']);
  expect(t.counts().loads).toBe(0);
  let created = 0;
  class Fake {
    constructor() {
      created++;
    }
  }
  const audio = createAudioEngine({
    audioContext: Fake as unknown as new () => AudioContext,
    gestureTarget: null,
    storage: null,
    search: '',
  });
  createPoliceSound(audio).prepare();
  expect(created).toBe(0);
  expect(audio.debug().played).toBeEmpty();
  audio.dispose();
});
