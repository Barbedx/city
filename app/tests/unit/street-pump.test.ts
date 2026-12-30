// The street pumps: where they stand, how one is pressed, and that every body reaches the water.
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { createPumpThings, leverTurn, PIVOT_M } from '../../src/app/pump-things';
import { besidePump, createPumps, momentAt, sideOf } from '../../src/app/pumps';
import type { Session } from '../../src/app/session';
import type { PlayerInput } from '../../src/game/state';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import {
  BONE_FLOATS,
  createCrowdPose,
  createCrowdRig,
  writeCrowdPose,
} from '../../src/render/avatars/crowd-pose';
import { lips } from '../../src/render/avatars/meal-grip';
import { BONE, PEOPLE_BONES } from '../../src/render/avatars/people-bones';
import { addMoves, parseClips } from '../../src/render/avatars/people-clips';
import { PLAYER_BODIES, PLAYER_BODY_KEYS } from '../../src/render/avatars/player-wardrobe';
import { drinkAtPump, leverShare, PUMP_TIMES, SIPS } from '../../src/render/avatars/pump-drink';
import type { ThingModel } from '../../src/render/city/things/library-types';
import type { ThingStore } from '../../src/render/city/things/thing-store';
import { seasonNow } from '../../src/season/state';
import { NODE } from '../../tools/things/pump';

const PUBLIC = join(import.meta.dir, '../../public');
const { things } = JSON.parse(readFileSync(join(PUBLIC, 'assets/things/street.json'), 'utf8')) as {
  things: Record<string, [number, number, number, number, number][]>;
};

test('the pump of OpenStreetMap stands beside its street, and only one is there', () => {
  const near = things['water_pump']!.filter(
    ([x, , z]) => Math.hypot(x - NODE[0], z - NODE[1]) < 100,
  );
  expect(near).toHaveLength(1);
  const [x, , z] = near[0]!;
  expect(Math.hypot(x - NODE[0], z - NODE[1])).toBeLessThan(4.1);
});

test.if(existsSync(join(PUBLIC, 'okhtyrka/drive.json')))(
  'no pump stands on a carriageway or before a door',
  () => {
    const { roads } = JSON.parse(readFileSync(join(PUBLIC, 'okhtyrka/drive.json'), 'utf8')) as {
      roads: [string, [number, number][]][];
    };
    for (const [x, , z] of things['water_pump']!)
      for (const [, axis] of roads)
        for (let i = 1; i < axis.length; i++) {
          const [[ax, az], [bx, bz]] = [axis[i - 1]!, axis[i]!];
          const [dx, dz] = [bx - ax, bz - az];
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); // prettier-ignore
          expect(Math.hypot(ax + dx * t - x, az + dz * t - z)).toBeGreaterThan(2.5);
        }
  },
);

test('the lever goes down at its far end and keeps the direction of the pump', () => {
  for (const yaw of [0, 1.3, -2.4]) {
    const [x, y, z, w] = leverTurn(yaw, 1);
    const end = new Vector3(0, 0, 1).applyRotationQuaternionInPlace(new Quaternion(x, y, z, w));
    expect(end.y).toBeCloseTo(-Math.sin(0.36), 5);
    // Away from the spout, which looks to (-sin yaw, -cos yaw).
    expect(end.x / Math.cos(0.36)).toBeCloseTo(Math.sin(yaw), 5);
    expect(end.z / Math.cos(0.36)).toBeCloseTo(Math.cos(yaw), 5);
  }
});

test('the walker takes the free side of the column', () => {
  const pump = { x: 10, z: 20, yaw: 0.7 };
  const right = besidePump(pump, 0.9, 0.4);
  const left = besidePump(pump, -0.9, 0.4);
  expect(sideOf(pump, right.x, right.z, () => true)).toBe(1);
  expect(sideOf(pump, left.x, left.z, () => true)).toBe(-1);
  const wall = besidePump(pump, 0.5, 0);
  const clear = (x: number, z: number) => Math.hypot(x - wall.x, z - wall.z) > 0.1;
  expect(sideOf(pump, right.x, right.z, clear)).toBe(-1);
  expect(sideOf(pump, right.x, right.z, () => false)).toBe(0);
});

test('every body holds the lever, fills the palm and brings it to the lips', async () => {
  const read = (name: string) => Bun.file(join(PUBLIC, `people/${name}.bin`)).bytes();
  const clips = parseClips(await read('clips'));
  addMoves(clips, parseClips(await read('moves')));
  for (const body of PLAYER_BODY_KEYS) {
    const file = await parseCrowd(await read(`player/${body}`), MeshoptDecoder);
    const rig = createCrowdRig(rigOf(file, 0), clips, body);
    const rows = new Float32Array((PEOPLE_BONES.length + 2) * BONE_FLOATS);
    const joint = (bone: number, delta = Vector3.Zero()): Vector3 => {
      const at = bone * BONE_FLOATS;
      return Vector3.FromArray(rig.restPlace, 3 * bone)
        .add(delta.scale(rig.hipM / 1.0254))
        .scale(rows[at + 7]!)
        .applyRotationQuaternionInPlace(Quaternion.FromArray(rows, at))
        .add(Vector3.FromArray(rows, at + 4));
    };
    /** The middle of the palm, as pump-drink.ts means it. */
    const cupOf = (left: boolean): Vector3 => {
      const [f, p] = [new Vector3(-0.4308, -0.4713, 0.7696), new Vector3(0.7557, -0.6545, 0.0222)];
      const mirror = left ? -1 : 1;
      const at = f.scale(0.05).add(p.scale(0.016)).scale(PLAYER_BODIES[body].heightM);
      return joint(left ? BONE.hand_l : BONE.hand_r).add(
        at
          .multiplyByFloats(mirror, 1, 1)
          .applyRotationQuaternionInPlace(
            Quaternion.FromArray(rows, (left ? BONE.hand_l : BONE.hand_r) * BONE_FLOATS),
          ),
      );
    };
    const palm = (left: boolean): Vector3 => {
      const wrist = joint(left ? BONE.hand_l : BONE.hand_r);
      const elbow = joint(left ? BONE.lowerarm_l : BONE.lowerarm_r);
      return wrist.add(wrist.subtract(elbow).scale(0.24));
    };
    for (const side of [1, -1]) {
      const at = (timeS: number) => {
        const pose = createCrowdPose();
        const moment = momentAt(side, timeS);
        drinkAtPump(pose, PLAYER_BODIES[body].heightM, moment);
        writeCrowdPose(rig, pose, rows, 0);
        return moment;
      };
      for (const timeS of [1.5, 3.42]) {
        const { spout, lever, spoutLeft } = at(timeS);
        const cup = cupOf(spoutLeft);
        const label = `${body} ${side} ${timeS} ${cup
          .asArray()
          .map(v => v.toFixed(2))
          .join()}`;
        expect(Math.hypot(cup.x - spout[0], cup.z - spout[2]), label).toBeLessThan(0.05);
        expect(spout[1] - cup.y, label).toBeWithin(0, 0.09);
        expect(Vector3.Distance(palm(!spoutLeft), Vector3.FromArray(lever)), label).toBeLessThan(0.05); // prettier-ignore
      }
      for (const [from, to] of SIPS) {
        const { spoutLeft } = at((from + to) / 2);
        const far = Vector3.Distance(cupOf(spoutLeft), joint(BONE.head, lips[body]));
        expect(far, `${body} ${side} lips`).toBeWithin(0.015, 0.075);
      }
    }
  }
});

function fakeGame(climbing = false) {
  const log: string[] = [];
  const walker = { x: 1.1, y: 0, z: 0.2, yaw: 0, grounded: true, swimming: false };
  const pump = { x: 0, y: 0, z: 0, yaw: 0, share: 0, press: (v: number) => (pump.share = v) };
  const s = {
    pumpPlaces: [pump],
    onDispose() {},
    onFoot: () => true,
    keyboardOwned: () => false,
    impacts: { kind: () => null },
    stage: null,
    collision: { isClear: () => true },
    walker: {
      get: () => walker,
      aloft: () => false,
      riding: () => false,
      clambering: () => climbing,
      place: (x: number, z: number, yaw: number) => Object.assign(walker, { x, z, yaw }),
    },
    playerCamera: {
      setScene: (v: unknown) => log.push(v ? 'scene' : 'back'),
      body: { pump: (v: unknown) => (s.moment = v) },
    },
    moment: null as unknown,
    input: { setLook() {} },
    audio: { play: ({ sound }: { sound: string }) => log.push(sound) },
    economy: { say: (text: string) => log.push(text) },
    touchControls: { setCanEnter: (_: boolean, action: string) => log.push(action) },
  };
  return { s, log, walker, pump, pumps: createPumps(s as unknown as Session) };
}

test('a step ends the drink at once, and the lever comes up', () => {
  const { s, log, walker, pump, pumps } = fakeGame();
  const hint = { textContent: '', style: { display: 'none' } } as unknown as HTMLElement;
  expect(pumps.prompt(hint)).toBe(true);
  expect(hint.textContent).toBe('G — напитися води');
  expect(pumps.toggle()).toBe(true);
  expect(pumps.prompt(hint)).toBe(false);
  // Before the water: a scene of its own needs no picture here.
  for (let t = 0; t < PUMP_TIMES.water - 0.1; t += 0.05) pumps.frame(0.05);
  expect(walker.x).toBeCloseTo(0.5, 2);
  expect(walker.z).toBeCloseTo(0, 2);
  expect(pump.share).toBeGreaterThan(0.9);
  expect(log).toContain('pump-lever');
  const still = { forward: 0, strafe: 0, buttons: 0, yaw: 2 } as PlayerInput;
  pumps.steer(still);
  expect(still.yaw).toBeCloseTo(Math.PI / 2);
  expect(pumps.busy()).toBe(true);
  pumps.steer({ ...still, forward: 1 });
  expect(pumps.busy()).toBe(false);
  expect(pump.share).toBe(0);
  expect(s.moment).toBeNull();
  expect(log.at(-1)).toBe('back');
  // A short pause, then again.
  expect(pumps.toggle()).toBe(false);
  for (let i = 0; i < 30; i++) pumps.frame(0.05);
  expect(pumps.toggle()).toBe(true);
});

test('the pump goes before a car that is further away than itself', () => {
  const { pumps } = fakeGame();
  expect(pumps.within(2)).toBe(true);
  expect(pumps.within(0.8)).toBe(false);
});

test('the lever is up before and after the drink and down while the water runs', () => {
  expect(leverShare(0)).toBe(0);
  expect(leverShare(PUMP_TIMES.water)).toBe(1);
  expect(leverShare(PUMP_TIMES.release)).toBe(1);
  expect(leverShare(PUMP_TIMES.end)).toBe(0);
});

test('a pump of the plan becomes a column with a lever, and ice in winter only', () => {
  const names = ['water_pump', 'pump-body', 'pump-lever', 'pump-ice'];
  const hidden = new Map<number, boolean>();
  const added: { model: number; y: number }[] = [];
  const store = {
    add: (thing: { model: number; y: number }) => added.push(thing) - 1,
    setHidden: (slot: number, on: boolean) => hidden.set(slot, on),
    setPose() {},
  } as unknown as ThingStore;
  const s = { pumpPlaces: [] as unknown[] } as unknown as Session;
  const winter = seasonNow.winter;
  try {
    seasonNow.winter = false;
    const pumps = createPumpThings(s, store, names.map(name => ({ name })) as ThingModel[]);
    expect(pumps.isPump(0)).toBe(true);
    const wall = pumps.add({ model: 0, x: 1, y: 2, z: 3, yaw: 0, seed: 0 });
    expect(wall.model).toBe(1);
    expect(added.map(({ model }) => model)).toEqual([1, 2, 3]);
    expect(added[1]!.y).toBeCloseTo(2 + PIVOT_M);
    expect(hidden.get(2)).toBe(true);
    seasonNow.winter = true;
    pumps.frost();
    expect(hidden.get(2)).toBe(false);
    expect(s.pumpPlaces).toHaveLength(1);
  } finally {
    seasonNow.winter = winter;
  }
});

test('nobody drinks in the middle of a climb', () => {
  const { pumps } = fakeGame(true);
  expect(pumps.toggle()).toBe(false);
  expect(pumps.busy()).toBe(false);
});
