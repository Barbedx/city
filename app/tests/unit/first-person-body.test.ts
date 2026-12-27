// The player who looks out of their own body: what of it is drawn and what keeps out of the view.
import { afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { ThinEngine } from '@babylonjs/core/Engines/thinEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { createPlayerCamera } from '../../src/camera/player-camera';
import type { PlayerState } from '../../src/game/state';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import { BONE_FLOATS } from '../../src/render/avatars/crowd-pose';
import { configurePeopleAssetLoader } from '../../src/render/avatars/people-assets';
import { BONE } from '../../src/render/avatars/people-bones';
import { DEFAULT_LOOK } from '../../src/render/avatars/player-look';
import { outfitOf } from '../../src/render/avatars/player-outfit';

const PUBLIC_PEOPLE = resolve(import.meta.dirname, '../../public/people');
configurePeopleAssetLoader(async rel => new Uint8Array(readFileSync(resolve(PUBLIC_PEOPLE, rel))));

const FRAME_S = 1 / 60;
const GROUND_Y = 3;
const YAW = 0.8;

let engine: NullEngine;
let scene: Scene;
let nowMs: number;
let rows: Float32Array | null;
let rest: Float32Array;
let clock: ReturnType<typeof spyOn>;
beforeAll(async () => {
  const file = new Uint8Array(readFileSync(resolve(PUBLIC_PEOPLE, 'player/youth.bin')));
  rest = rigOf(await parseCrowd(file, MeshoptDecoder), 0);
});
beforeEach(() => {
  rows = null;
  nowMs = 1000;
  clock = spyOn(performance, 'now').mockImplementation(() => nowMs);
  engine = new NullEngine();
  scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  // No graphics card takes the rows of bones.
  spyOn(engine as ThinEngine, 'updateTextureData').mockImplementation((_texture, data) => {
    rows = data as Float32Array;
  });
});
afterEach(() => {
  scene.dispose();
  engine.dispose();
  clock.mockRestore();
});

async function rig() {
  const cam = createPlayerCamera(scene);
  let state: PlayerState = {
    x: 4,
    y: GROUND_Y,
    z: -7,
    yaw: YAW,
    pitch: 0,
    vy: 0,
    grounded: true,
    buttons: 0,
    lastSeq: 0,
  };
  const run = (seconds: number, mps = 0, each?: () => void, change: Partial<PlayerState> = {}) => {
    for (let i = 0; i < Math.round(seconds / FRAME_S); i++) {
      nowMs += FRAME_S * 1000;
      const way = mps * FRAME_S;
      state = {
        ...state,
        ...change,
        x: state.x - Math.sin(YAW) * way,
        z: state.z - Math.cos(YAW) * way,
      };
      cam.update(state, state, 1, -1);
      each?.();
    }
  };
  for (let i = 0; i < 400 && !cam.bodyReady(); i++) {
    await Bun.sleep(5);
    run(FRAME_S);
  }
  const mesh = () => scene.getMeshByName('ped-crowd-player')!;
  const drawn = () => mesh().isEnabled();
  const shadow = () => scene.getMeshByName('ped-shadows')!.isVisible;
  const triangles = () => mesh().subMeshes[0]!.indexCount;
  /** The joint of the neck, as the shader would place it. */
  const neck = (): Vector3 => {
    const at = BONE.neck_01 * BONE_FLOATS;
    const row = rows!;
    const turn = Quaternion.FromArray(row, at);
    return Vector3.FromArray(rest, BONE.neck_01 * 3)
      .scaleInPlace(row[at + 7]!)
      .applyRotationQuaternion(turn)
      .addInPlaceFromFloats(row[at + 4]!, row[at + 5]!, row[at + 6]!);
  };
  return { cam, run, drawn, shadow, triangles, neck, at: () => state };
}

/** Place of a point ahead of the player's eyes, m. */
const ahead = (from: { x: number; z: number }, of: { x: number; z: number }): number =>
  -(of.x - from.x) * Math.sin(YAW) - (of.z - from.z) * Math.cos(YAW);

describe('the own body from the first person', () => {
  test('is drawn without its head, in the same clothes, over its own shadow', async () => {
    const r = await rig();
    r.run(0.2);
    expect([r.drawn(), r.shadow()]).toEqual([true, true]);
    const own = r.triangles();
    r.cam.setMode('third');
    r.run(0.2);
    expect(r.drawn()).toBe(true);
    expect(r.triangles()).toBeGreaterThan(own);
    r.cam.setMode('first');
    r.run(0.2);
    expect(r.triangles()).toBe(own);

    const look = { ...DEFAULT_LOOK, body: 'man', hat: 'combat_helmet', mask: 'domino' } as const;
    for (const service of [null, 'police'] as const) {
      const whole = outfitOf(look, service);
      const eyes = outfitOf(look, service, false, true);
      expect(eyes.palette).toEqual(whole.palette);
      expect(whole.parts).toEqual(expect.arrayContaining(eyes.parts));
      expect(eyes.parts).not.toContain('head');
      expect(eyes.parts).not.toContain(look.hat);
      expect(eyes.parts).toContain('hands');
    }
  });

  test('the collar stays behind the eyes standing, walking and running', async () => {
    const r = await rig();
    for (const mps of [0, 4, 7]) {
      r.run(2, mps, () => {
        const { x, y, z } = r.neck();
        expect(ahead(r.at(), { x, z })).toBeCloseTo(-0.25, 3);
        expect(y).toBeLessThan(r.cam.camera.position.y - 0.05);
      });
    }
  });

  test('does not get in the way: a fall, a swim, a move, a seat', async () => {
    const r = await rig();
    r.run(0.5, 0, undefined, { swimming: true });
    expect(r.drawn()).toBe(false);
    r.run(0.5, 0, undefined, { swimming: false });
    expect(r.drawn()).toBe(true);

    r.cam.body.hold({ clip: 'idle', timeS: 0 });
    r.run(0.1);
    expect([r.drawn(), r.shadow()]).toEqual([false, true]);
    r.cam.body.hold(null);
    r.run(0.1);
    expect(r.drawn()).toBe(true);

    r.cam.knockDown('lie');
    r.run(1.5);
    expect(r.drawn()).toBe(false);
    r.cam.standUp();
    r.run(0.1);
    expect(r.drawn()).toBe(true);

    r.cam.setPassengerSeat({ x: 4, y: GROUND_Y, z: -7, yaw: 0 });
    expect(r.drawn()).toBe(false);
    r.cam.setPassengerSeat(null);
    r.cam.setBodyVisible(false);
    expect([r.drawn(), r.shadow()]).toEqual([false, false]);
  });

  test('waits without dancing before the own eyes', async () => {
    const r = await rig();
    r.run(30);
    expect(r.cam.body.acting()).toBeNull();
    expect(r.drawn()).toBe(true);
  });
});
