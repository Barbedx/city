import { expect, test } from 'bun:test';
import { createStreetSound } from '../../src/app/street-sound';
import type { Session } from '../../src/app/session';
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
  for (const id of ['police-duster', 'police-corolla']) {
    const clip = engineProfile(id)?.clip;
    expect(clip).toBe(id.slice('police-'.length));
    if (clip) clips.add(clip);
  }
  expect(engineProfile('bogdan')?.clip).toBe('isuzu-4hk1');
  expect(engineProfile('nexia')?.clip).toBe('lanos');
  expect(clips.size).toBe(12);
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

function mockAudio() {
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
    volume: 1,
    play: (_: unknown, render?: (v: import('../../src/audio/synth').Voice) => void) => {
      render?.({ ctx, out: node() as unknown as AudioNode, noise: {} as AudioBuffer, t: 0 });
      return true;
    },
  };
  return { audio, starts };
}

test('a late decode never starts playback on its own or leaks into another car', async () => {
  const calls: string[] = [];
  const { audio, starts } = mockAudio();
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

test('one passing engine follows the closest moving car and shares its clip with the driver', async () => {
  const calls: string[] = [];
  const { audio, starts } = mockAudio();
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      return new Response('audio');
    }) as typeof fetch;
    const traffic = (model: string, x: number) => ({
      from: { x: x - 1, z: 0 },
      to: { x, y: 0, z: 0 },
      length: 4,
      model,
      wrecked: false,
    });
    const cars = [traffic('jetta', 6), traffic('police-duster', 4)];
    const patrol = {
      x: 24,
      yaw: 0,
      speed: 5,
      z: 0,
      spec: { id: 'police-corolla', length: 4.6 },
      mesh: { position: { y: 0 } },
    };
    const street = createStreetSound({
      audio,
      params: { time: 'day' },
      surfaceIndex: { heightAt: () => 0 },
      scene: {
        activeCamera: {
          globalPosition: { x: 0, y: 0, z: 0 },
          getWorldMatrix: () => ({ m: [1, 0, 0] }),
        },
      },
      law: { policeCars: () => [patrol] },
      traffic: {
        forEachNearbyCar: (
          _x: number,
          _z: number,
          _r: number,
          visit: (c: (typeof cars)[number]) => void,
        ) => cars.forEach(visit),
      },
    } as unknown as Session);
    street(0.1);
    audio.muted = false;
    audio.volume = 0;
    street(0.1);
    audio.volume = 1;
    cars.push(traffic('smart', 2));
    street(0.1);
    expect(calls).toEqual([]);
    cars.pop();
    street(0.1);
    expect(calls).toEqual(['/assets/engines/duster.wav']);
    await Bun.sleep(0);
    street(0.1);
    street(0.1);
    expect(starts).toHaveLength(1);
    const motor = createMotorSound(audio);
    motor(0.1, 5, 0, 1300, false, 'police-duster');
    expect(starts).toHaveLength(2);
    expect(calls).toHaveLength(1);
    patrol.x = 2;
    street(0.1);
    expect(calls).toEqual(['/assets/engines/duster.wav', '/assets/engines/corolla.wav']);
    await Bun.sleep(0);
    street(0.1);
    expect(starts).toHaveLength(3);
  } finally {
    globalThis.fetch = original;
  }
});

test('hear an idling route bus by the kerb and keep its engine when riding past a closer vehicle', async () => {
  const { audio, starts } = mockAudio();
  const calls: string[] = [];
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      return new Response('audio');
    }) as typeof fetch;
    let riding = false,
      hidden = false;
    const street = createStreetSound({
      audio,
      params: { time: 'day' },
      surfaceIndex: { heightAt: () => 0 },
      traffic: { forEachNearbyCar() {} },
      scene: {
        activeCamera: {
          globalPosition: { x: 0, y: 0, z: 0 },
          getWorldMatrix: () => ({ m: [1, 0, 0] }),
        },
      },
      buses: {
        forEachEngine(visit: (p: unknown, kind: string, speed: number, aboard: boolean) => void) {
          if (!hidden)
            visit({ x: riding ? 15 : 3, y: 0, z: -3, yaw: 0 }, 'city', riding ? 8 : 0, riding);
          visit({ x: 2, y: 35, z: -3, yaw: 0 }, 'intercity', 12, false);
          visit({ x: 9, y: 0, z: -3, yaw: 0 }, 'intercity', -2, false);
        },
      },
    } as unknown as Session);
    street(0.1);
    expect(calls).toEqual([]);
    audio.muted = false;
    street(0.1);
    await Bun.sleep(0);
    street(0.1);
    expect(calls).toEqual(['/assets/engines/bus-city.wav']);
    riding = true;
    street(0.1);
    expect(starts).toHaveLength(1);
    expect(calls).toHaveLength(1);
    hidden = true;
    street(0.1);
    await Bun.sleep(0);
    street(0.1);
    expect(calls).toEqual(['/assets/engines/bus-city.wav', '/assets/engines/bus-coach.wav']);
    expect(starts).toHaveLength(2);
  } finally {
    globalThis.fetch = original;
  }
});
