import { expect, test } from 'bun:test';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd } from '../../src/render/avatars/crowd-data';
import { createCrowdPose } from '../../src/render/avatars/crowd-pose';
import { dress } from '../../src/render/avatars/crowd-wardrobe';
import {
  COVER_S,
  CROSS_S,
  needsScarf,
  pray,
  scarfStage,
  scarfDrape,
} from '../../src/render/avatars/devotion';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import { DEFAULT_LOOK } from '../../src/render/avatars/player-look';
import { outfitOf } from '../../src/render/avatars/player-outfit';
import { SERVICE } from '../../src/site/cathedral/congregation';
import { DOORS, toWorld, walkable, yawOf } from '../../src/site/cathedral/plan';
import { createThreshold } from '../../src/site/cathedral/threshold';

const packed = async (file: string) =>
  parseCrowd(await Bun.file(`public/people/${file}.bin`).bytes(), MeshoptDecoder);

test('church dress applies to every female body, including the player, and leaves the saved look alone', async () => {
  const data = await packed('crowd/crowd');
  for (const variant of PEOPLE_VARIANTS) {
    const shape = data.manifest.shapes.find(s => s.key === variant.shape)!;
    const outfit = dress(
      { variant, id: 51, look: 'a', habit: 'plain', running: false, evening: false, worship: true },
      shape,
    );
    expect(outfit.parts.includes('scarf')).toBe(
      ['woman', 'girl', 'teenGirl', 'oldWoman'].includes(variant.category),
    );
    if (variant.shape === 'elderMan') expect(shape.parts.vestments).toBeDefined();
  }
  for (const body of ['woman', 'girl13', 'girl'] as const) {
    const look = { ...DEFAULT_LOOK, body };
    const outfit = outfitOf(look, null, false, false, needsScarf(body));
    expect(outfit.parts).toContain('scarf');
    expect((await packed(`player/${body}`)).manifest.shapes[0]!.parts.scarf).toBeDefined();
    expect(outfitOf(look).parts).not.toContain('scarf');
  }
});

test('step back cancels, both hands lift the cloth before the right hand moves forehead, abdomen, right, left', () => {
  const pose = createCrowdPose();
  pray(pose, 1, 0.83, true);
  expect(pose.secondTarget?.left).toBe(true);
  const points = [0.46, 1.08, 1.56, 2.16].map(t => {
    pray(pose, 1, t + COVER_S, true);
    expect(pose.secondTarget).toBeUndefined();
    expect(pose.target?.left).toBe(false);
    return pose.target!;
  });
  expect(points[0]!.y).toBeGreaterThan(0.9);
  expect(points[1]!.y).toBeLessThan(0.7);
  expect(points[2]!.x).toBeLessThan(0);
  expect(points[3]!.x).toBeGreaterThan(0);
  for (const scarf of [true, false])
    for (const { out, face } of DOORS) {
      let time: number | null = null;
      const gate = createThreshold({ scarf: () => scarf, pray: t => (time = t), watch: () => {} });
      const yaw = yawOf(-out.u, -out.v);
      const at = {
        ...toWorld(face.u + out.u * 0.7, face.v + out.v * 0.7),
        y: 0,
        yaw,
        pitch: 0,
        vy: 0,
        grounded: true,
        buttons: 0,
        lastSeq: 0,
      };
      const input = { yaw, buttons: 0, forward: 1, strafe: 0, seq: 1 };
      expect(gate.ready(at, input, 1)).toBe(false);
      expect(gate.busy()).toBe(true);
      expect(gate.ready(at, { ...input, forward: -1 }, 1)).toBe(false);
      expect(time).toBeNull();
      expect(gate.ready(at, input, CROSS_S + (scarf ? COVER_S : 0) - 0.01)).toBe(false);
      expect(gate.ready(at, { ...input, forward: 0 }, 0.02)).toBe(true);
      gate.enter(true);
      expect(gate.busy()).toBe(false);
      gate.enter(false);
      expect(time).toBeNull();
    }
});

test('the congregation blocks their own footprints but not the aisle', () => {
  for (let u = -5; u < 5; u += 0.25) expect(walkable(u, 0, 0.28)).toBe(true);
  for (const { u, v } of SERVICE) {
    expect(walkable(u, v, 0.28)).toBe(false);
  }
});

test('the cloth rises over the hair before the ends close; skipping or cancelling clears its motion', () => {
  const look = { ...DEFAULT_LOOK, body: 'woman' as const, hair: 'long' };
  const parts = (t: number | null) => outfitOf(look, null, false, false, scarfStage(t)).parts;
  expect(parts(0)).not.toContain('scarf');
  expect(parts(0.6)).toContain('long');
  expect(parts(0.6)).toContain('scarf');
  expect(parts(1.3)).not.toContain('long');
  expect(parts(Infinity)).toEqual(parts(COVER_S));
  expect(parts(null)).toEqual(parts(0));
  const motion = new Float32Array(4);
  for (const end of [null, Infinity, COVER_S]) {
    scarfDrape(motion, 1, 0.55);
    expect(motion[2]).toBeLessThan(0);
    expect(motion[3]).toBeGreaterThan(0.1);
    scarfDrape(motion, 1, 0.92);
    expect(motion[2]).toBeGreaterThan(0);
    scarfDrape(motion, 1, 1.55);
    expect(motion[1]).toBeGreaterThan(0);
    expect(motion[1]).toBeLessThan(1);
    scarfDrape(motion, 1, end);
    expect([...motion]).toEqual([0, 0, 0, 0]);
  }
});
