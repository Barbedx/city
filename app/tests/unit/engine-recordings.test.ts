import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { engineProfile, recordingRate } from '../../src/audio/engine-recordings';
import { createMotorSound, engineHz } from '../../src/audio/street';
import { CAR_SPECS } from '../../src/drive/car-specs';

const root = resolve(import.meta.dir, '../../public/assets/engines');

test('every combustion model has a profile and every recorded loop ships with credits', async () => {
  const credits = await Bun.file(resolve(root, 'CREDITS.txt')).text();
  const clips = new Set<string>();
  for (const [model, car] of Object.entries(CAR_SPECS)) {
    const profile = engineProfile(model);
    expect(Boolean(profile)).toBe(!car.electric);
    if (profile?.clip) clips.add(profile.clip);
  }
  expect(clips.size).toBe(6);
  for (const clip of clips) {
    const name = `${clip}.wav`;
    expect(credits).toContain(name);
    const data = await Bun.file(resolve(root, name)).arrayBuffer();
    const header = new DataView(data);
    expect(header.getUint32(0)).toBe(0x52494646); // RIFF
    expect(header.getUint16(22, true)).toBe(1);
    expect(header.getUint32(24, true)).toBe(24_000);
    const pcm = new Int16Array(data, 44);
    expect(pcm.length).toBeGreaterThan(24_000);
    expect(pcm.length).toBeLessThan(3 * 24_000);
    expect(Math.abs(pcm[0]! - pcm.at(-1)!)).toBeLessThan(0.08 * 32768);
    expect(pcm.some(x => Math.abs(x) > 8192)).toBe(true);
  }
});

test('recorded pitch rises on throttle and falls at a shift', () => {
  const pitch = engineProfile('jetta')!.pitch;
  const rate = (speed: number, load: number) => recordingRate(engineHz(speed, 1333, load), pitch);
  expect(rate(0, 0)).toBeLessThan(rate(0, 1));
  expect(rate(8, 1)).toBeGreaterThan(rate(10, 1));
  expect(rate(8, 1)).toBeLessThan(2.5);
});

test('a late decode never starts playback on its own or leaks into another car', async () => {
  const calls: string[] = [];
  const buffer = {} as AudioBuffer;
  const starts: AudioBuffer[] = [];
  const param = { setTargetAtTime() {}, cancelScheduledValues() {} };
  const node = () => ({
    gain: param,
    frequency: param,
    Q: param,
    pan: param,
    playbackRate: param,
    buffer: null as AudioBuffer | null,
    connect: (to: unknown) => to,
    start() {
      if (this.buffer === buffer) starts.push(buffer);
    },
    stop() {},
  });
  const ctx = {
    createBufferSource: node,
    createOscillator: node,
    createStereoPanner: node,
    createGain: node,
    createBiquadFilter: node,
    decodeAudioData: async () => buffer,
    currentTime: 0,
  } as unknown as AudioContext;
  const audio = {
    muted: true,
    play: (_: unknown, render?: (v: import('../../src/audio/synth').Voice) => void) => {
      render?.({ ctx, out: node() as unknown as AudioNode, noise: {} as AudioBuffer, t: 0 });
      return true;
    },
  };
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      if (url.includes('jimny')) throw new Error('offline');
      return new Response('audio');
    }) as typeof fetch;
    const motor = createMotorSound(audio);
    const drive = (id: string) => motor(0.1, 0, 0, 1300, !!CAR_SPECS[id]!.electric, id);
    drive('jetta');
    audio.muted = false;
    drive('smart');
    drive('tavria');
    expect(calls).toHaveLength(0);
    drive('jetta');
    drive('jimny');
    await Bun.sleep(0);
    drive('jimny');
    expect(starts).toHaveLength(0);
    drive('jetta');
    drive('jetta');
    expect(starts).toHaveLength(1);
    expect(calls).toEqual(['/assets/engines/jetta.wav', '/assets/engines/jimny.wav']);
  } finally {
    globalThis.fetch = original;
  }
});
