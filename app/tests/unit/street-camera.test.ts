import { expect, spyOn, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { createPlayerCamera } from '../../src/camera/player-camera';
import { createHelicopterWorld } from '../../src/drive/helicopter-obstacles';

const facade = [-6, 0.48, 6, 0.48, 6, 8, -6, 8, 0, 6];
function setup(buildings = [facade]) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const cam = createPlayerCamera(scene);
  const world = createHelicopterWorld({ surface: { buildings }, groundAt: () => 0 });
  cam.setWalls(world.wallLimit);
  const player = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    vy: 0,
    grounded: true,
    buttons: 0,
    lastSeq: 0,
  };
  return {
    cam,
    player,
    dispose() {
      cam.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}

for (const mode of ['third', 'orbit'] as const) {
  test(`${mode} stays outside a streamed facade even with no pickable mesh`, () => {
    const { cam, player, dispose } = setup();
    try {
      cam.setMode(mode);
      for (const yaw of [0, 1.3, -1.3]) {
        player.yaw = yaw;
        cam.update(player, player, 1, 0, yaw);
        expect(cam.get().z).toBeLessThan(0.32);
        expect(cam.get().yaw).toBeCloseTo(yaw);
      }
    } finally {
      dispose();
    }
  });
}

test('an obstruction retracts immediately; removing it eases only distance, never yaw', () => {
  let now = 1000;
  const clock = spyOn(performance, 'now').mockImplementation(() => now);
  const { cam, player, dispose } = setup();
  try {
    cam.setMode('orbit');
    const turn = (yaw: number, ms: number) => {
      now += ms;
      cam.update(player, player, 1, 0, yaw);
      expect(cam.get().yaw).toBeCloseTo(yaw);
      return Math.hypot(cam.get().x - player.x, cam.get().z - player.z);
    };
    const side = Math.PI / 2;
    expect(turn(side, 16)).toBeCloseTo(3);
    const blocked = turn(0, 16);
    expect(blocked).toBeGreaterThan(0);
    expect(blocked).toBeLessThan(0.32);
    const easing = turn(side, 16);
    expect(easing).toBeGreaterThan(blocked);
    expect(easing).toBeLessThan(1);
    expect(turn(side, 800)).toBeCloseTo(3);
    expect(turn(0, 16)).toBeCloseTo(blocked);
    player.x = 20;
    expect(turn(0, 16)).toBeCloseTo(3);
  } finally {
    dispose();
    clock.mockRestore();
  }
});

test('the nearest thin wall blocks a clear endpoint, but not views above or below it', () => {
  const { cam, player, dispose } = setup([
    [-2, 2, 2, 2, 2, 2.2, -2, 2.2, 1, 4],
    [-2, 1, 2, 1, 2, 1.05, -2, 1.05, 1, 4],
  ]);
  try {
    cam.setMode('orbit');
    for (const y of [4, -2, 0]) {
      player.y = y;
      cam.update(player, player, 1, 0);
      expect(cam.get().z).toBeCloseTo(y === 0 ? 0.77 : 3);
    }
    cam.setMode('first');
    cam.update(player, player, 1, 0);
    expect(cam.get().z).toBe(0);
    cam.setMode('third');
    cam.setClip((_, desired) => desired);
    cam.update(player, player, 1, 0);
    expect(cam.get().z).toBeCloseTo(3);
  } finally {
    dispose();
  }
});
