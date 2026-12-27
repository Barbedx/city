// The people in the station: one small crowd of their own, so that all of them cost one draw call.
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { remembranceStart } from '../../calendar/remembrance';
import { loadOf } from '../../render/avatars/body-load';
import { createNearSteps } from '../../render/avatars/crowd-near';
import { parseCrowd, rigOf } from '../../render/avatars/crowd-data';
import { levelOf } from '../../render/avatars/crowd-format';
import {
  advanceGait,
  changeAct,
  createCrowdPose,
  createCrowdRig,
  writeCrowdPose,
  type CrowdPose,
} from '../../render/avatars/crowd-pose';
import { createCrowdRenderer, ROW_FLOATS } from '../../render/avatars/crowd-renderer';
import { uniform } from '../../render/avatars/crowd-uniform';
import { dress, type CrowdOutfit } from '../../render/avatars/crowd-wardrobe';
import { readPeopleFile } from '../../render/avatars/people-assets';
import { hasClip, type ClipName } from '../../render/avatars/people-clips';
import { loadClips, loadMoves } from '../../render/avatars/people-motion';
import { PEOPLE_VARIANTS, type PeopleShape } from '../../render/avatars/people-variants';
import * as police from './plan';

/** Whose metres the figures stand in. */
export interface Frame {
  name: string;
  detail?: boolean;
  elapsed?: (() => number) | undefined;
  toWorld(u: number, v: number): { x: number; z: number };
  yawOf(du: number, dv: number): number;
}

const SHADOW_PER_M = 0.21;
const BLEND_PER_S = 4;
const BOW_RAD = 0.32;

export interface Cast {
  officer: boolean;
  woman?: boolean;
  shape?: PeopleShape;
  worship?: boolean;
  dress?(outfit: CrowdOutfit): void;
  gesture?(pose: CrowdPose, height: number): void;
  inspector?: boolean;
  /** Picks the body and the colours. */
  seed: number;
}

export interface Figure {
  u: number;
  v: number;
  yaw: number;
  /** Height of the floor or seat the clip starts from, m. */
  lift: number;
  /** A clip held or repeated; null stands. */
  clip: ClipName | null;
  /** One step towards a place of the plan; true when there. */
  walk(u: number, v: number, dt: number, mps?: number): boolean;
  face(du: number, dv: number): void;
}

export interface Figures {
  meshes: Mesh[];
  list: Figure[];
  /** Writes and uploads the poses. */
  frame(dt: number, floorY: number): void;
  dispose(): void;
}

export async function createFigures(
  scene: Scene,
  cast: readonly Cast[],
  { name, toWorld, yawOf, detail, elapsed }: Frame = { name: 'station', ...police },
): Promise<Figures> {
  const [data, clips] = await Promise.all([
    readPeopleFile('crowd/crowd.bin').then(file => parseCrowd(file, MeshoptDecoder)),
    loadClips(),
  ]);
  if (detail) {
    // Decode once before creating the texture. Fall back to the middle LOD on a missing file.
    const near = await readPeopleFile('crowd/crowd-near.bin').catch(() => null);
    if (near) {
      const decode = createNearSteps(data, near, MeshoptDecoder, () => {});
      while (!decode()) await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  if (!cast.every(c => c.worship)) await loadMoves(clips);
  const renderer = createCrowdRenderer(scene, data, {
    name: `ped-crowd-player-${name}`,
    rows: cast.length,
  });
  const bodies = cast.map((role, row) => {
    const { officer, woman, seed } = role;
    const category = woman ? 'woman' : 'man';
    const adults = PEOPLE_VARIANTS.filter(v =>
      role.shape ? v.shape === role.shape : v.category === category,
    );
    const variant = adults[seed % adults.length]!;
    const index = data.manifest.shapes.findIndex(s => s.key === variant.shape);
    const shape = data.manifest.shapes[index]!;
    const person = {
      id: 900 + seed,
      worship: role.worship ?? false,
      variant,
      look: seed % 2 ? ('a' as const) : ('b' as const),
      habit: 'plain' as const,
      running: false,
      evening: false,
    };
    const outfit = officer ? uniform(person, shape, false, role.inspector) : dress(person, shape);
    role.dress?.(outfit);
    renderer.setLook(row, outfit, shape);
    const pose = createCrowdPose();
    pose.scale = variant.heightM / shape.heightM;
    pose.headScale = outfit.headScale;
    pose.girth = outfit.girth;
    pose.timeS = seed * 1.7;
    return {
      pose,
      shape,
      outfit,
      rig: createCrowdRig(rigOf(data, index), clips, undefined, loadOf(variant)),
      steps: 0,
    };
  });
  renderer.beginList();
  bodies.forEach(({ outfit, shape }, row) => {
    for (const part of outfit.parts) {
      const levels = shape.parts[part];
      if (levels) renderer.add(levelOf(levels, data.nearReady ? 0 : 1), row);
    }
  });
  renderer.endList();

  const list: Figure[] = cast.map((_, row) => ({
    u: 0,
    v: 0,
    yaw: 0,
    lift: 0,
    clip: null,
    walk(u, v, dt, mps = 1.2) {
      const far = Math.hypot(u - this.u, v - this.v);
      if (far < 0.08) return true;
      const step = Math.min(far, mps * dt);
      this.face((u - this.u) / far, (v - this.v) / far);
      this.u += ((u - this.u) / far) * step;
      this.v += ((v - this.v) / far) * step;
      bodies[row]!.steps += step;
      return false;
    },
    face(du, dv) {
      this.yaw = yawOf(du, dv);
    },
  }));
  const turn = new Quaternion();
  return {
    meshes: [renderer.mesh],
    list,
    frame(dt, floorY) {
      const observing = remembranceStart(Date.now()) !== null;
      const seconds = elapsed?.();
      const advance = observing ? 0 : dt;
      list.forEach((figure, row) => {
        const body = bodies[row]!;
        const { pose, rig, shape } = body;
        const { x, z } = toWorld(figure.u, figure.v);
        const walking = body.steps > 0;
        pose.timeS = seconds === undefined ? pose.timeS + advance : cast[row]!.seed * 1.7 + seconds;
        pose.actS += advance;
        pose.pastS += advance;
        pose.pastWeight = Math.max(0, pose.pastWeight - dt * BLEND_PER_S);
        pose.walk += ((walking ? 1 : 0) - pose.walk) * Math.min(1, dt * 8);
        advanceGait(rig, pose, body.steps);
        body.steps = 0;
        const seated = figure.clip === 'sit_bench' || figure.clip === 'sit_eat';
        const lying = figure.clip === 'lie_bunk';
        const clip = walking || (observing && !seated && !lying) ? null : figure.clip;
        pose.lookPitch +=
          ((observing && !lying ? BOW_RAD : 0) - pose.lookPitch) * Math.min(1, dt * BLEND_PER_S);
        if (clip && pose.act !== clip) changeAct(pose, clip);
        const goal = clip ? 1 : 0;
        pose.actWeight +=
          Math.sign(goal - pose.actWeight) *
          Math.min(Math.abs(goal - pose.actWeight), dt * BLEND_PER_S);
        Quaternion.RotationYawPitchRollToRef(figure.yaw + Math.PI, 0, 0, turn);
        turn.toArray(pose.root);
        pose.x = x;
        const lift = clip && !hasClip(clips, clip) ? 0 : figure.lift;
        pose.y = floorY + lift;
        pose.z = z;
        pose.stoop = body.outfit.stoop;
        const gesture = cast[row]!.gesture;
        if (gesture) {
          pose.lookPitch = observing ? BOW_RAD : 0;
          pose.target = pose.secondTarget = undefined;
          if (!observing) gesture(pose, shape.heightM * pose.scale);
        }
        writeCrowdPose(rig, pose, renderer.rows, row * ROW_FLOATS);
        const radius = lift > 0 ? 0 : shape.heightM * pose.scale * SHADOW_PER_M;
        renderer.setGround(row, x, floorY + 0.005, z, radius);
      });
      renderer.uploadRows(0, list.length);
      renderer.shadows.setRows(list.length);
      const eye = scene.activeCamera?.globalPosition;
      if (eye) renderer.shadows.setEye(eye);
    },
    dispose: () => renderer.dispose(),
  };
}
