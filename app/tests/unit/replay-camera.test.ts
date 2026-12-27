import { expect, test } from 'bun:test';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { createReplayPlayer } from '../../src/app/replay-player';
import type { Session } from '../../src/app/session';
import { POSE } from '../../src/replay/kinds';

test('a tree between the replay camera and the subject leaves playback time intact', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const live = new UniversalCamera('live', Vector3.Zero(), scene);
  const s = {
    scene,
    playerCamera: { camera: live },
    quality: { get: () => 'low' },
    params: { time: 'day' },
    audio: { play: () => true },
    zp: { treesInBox: () => [[0, 0, 4.7, 1, 1]] },
  } as unknown as Session;
  const player = await createReplayPlayer(s, {
    count: 3,
    hz: 2,
    tracks: [
      {
        kind: 'legacy',
        key: 'me/car',
        channels: POSE,
        info: '',
        first: 0,
        frames: [
          [0, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
        ],
      },
    ],
    events: [],
  });
  try {
    player.choose('chase');
    player.update(0.25);
    expect(player.progress()).toBeCloseTo(0.25);
    expect(scene.activeCamera!.position.z).toBeLessThan(4);
    player.paused = true;
    player.update(0.2);
    expect(player.progress()).toBeCloseTo(0.25);
    player.restart();
    player.update(0.1);
    expect(player.progress()).toBeCloseTo(0.1);
    player.update(2);
    expect(player.progress()).toBe(1);
  } finally {
    player.stop();
    expect(scene.activeCamera).toBe(live);
    scene.dispose();
    engine.dispose();
  }
});
