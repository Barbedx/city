import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { football, type MatchInfo } from '../game/football';
import { stadiumBuild } from '../render/stadium-build';
import { stadiumSigns } from '../render/stadium-signs';
import { stadiumFans } from '../render/stadium-fans';
import { footballMotion } from './football-motion';
import { footballAudio } from './football-audio';
import { director } from './football-director';
import { createNearSteps } from '../render/avatars/crowd-near';
import { BALL_M, toWorld, type Goal } from '../game/goal-shot';
import { parseCrowd, rigOf } from '../render/avatars/crowd-data';
import { levelOf } from '../render/avatars/crowd-format';
import {
  advanceGait,
  createCrowdPose,
  createCrowdRig,
  restingArm,
  writeCrowdPose,
} from '../render/avatars/crowd-pose';
import { createCrowdRenderer, ROW_FLOATS } from '../render/avatars/crowd-renderer';
import { dress } from '../render/avatars/crowd-wardrobe';
import { readPeopleFile } from '../render/avatars/people-assets';
import { loadClips, loadMoves } from '../render/avatars/people-motion';
import { PEOPLE_VARIANTS } from '../render/avatars/people-variants';
import { createStadiumBall } from '../render/stadium-ball';
import type { Session } from './session';

const COUNT = 22;
const RUN_MPS = 2.6;
const GRASS_M = 0.05;
const HAIR = ['sidepart', 'curly', 'messy'];

export async function loadMatch(s: Session, goal: Goal, signal: AbortSignal) {
  const [file, data, clips, info] = await Promise.all([
    fetch('/football/match.bin', { signal }).then(r => r.arrayBuffer()),
    readPeopleFile('crowd/crowd.bin').then(file => parseCrowd(file, MeshoptDecoder)),
    loadClips(),
    fetch('/football/match.json', { signal }).then(r => r.json() as Promise<MatchInfo>),
  ]);
  if (signal.aborted) return;
  const replay = football(file, goal);
  void loadMoves(clips);
  const motion = footballMotion(signal);
  const grass = (x: number, z: number) => (s.collision?.heightAt(x, z) ?? goal.y) + GRASS_M;
  const build = stadiumBuild(s.scene, goal, grass);
  const signs = stadiumSigns(build);
  const audio = footballAudio(s.audio, info);
  const show = director(s, build, info);
  const fans = stadiumFans(build, data, clips);
  const finish = info.shots.find(a => a.goal)!.frame + 6;
  let unpack: (() => boolean) | undefined;
  let near = false;
  const crowd = createCrowdRenderer(s.scene, data, { name: 'ped-crowd-football', rows: COUNT });
  const ball = createStadiumBall(s.scene, goal);
  const index = data.manifest.shapes.findIndex(shape => shape.key === 'manSlim');
  const shape = data.manifest.shapes[index]!;
  const rig = createCrowdRig(rigOf(data, index), clips);
  const variants = PEOPLE_VARIANTS.filter(v => v.shape === 'manSlim');
  const players = Array.from({ length: COUNT }, (_, row) => {
    const variant = variants[row % variants.length]!;
    const look = dress(
      {
        id: row,
        variant,
        look: row % 2 ? 'a' : 'b',
        habit: 'plain',
        running: true,
        evening: false,
      },
      shape,
    );
    const pose = createCrowdPose();
    pose.scale = variant.heightM / shape.heightM;
    pose.trackedLegs = [restingArm(), restingArm()];
    return { pose, look, id: -1, limbs: [...pose.arms, ...pose.trackedLegs] };
  });
  function list() {
    crowd.beginList();
    players.forEach(({ id }, row) => {
      for (const part of ['head', 'tee', 'shorts', 'sneakers', HAIR[id % HAIR.length]!])
        crowd.add(levelOf(shape.parts[part]!, near ? 0 : 1), row);
    });
    crowd.endList();
  }
  void readPeopleFile('crowd/crowd-near.bin')
    .then(file => {
      if (!signal.aborted)
        unpack = createNearSteps(data, file, MeshoptDecoder, crowd.uploadGeometry);
    })
    .catch(error => console.warn('Football detail:', error));
  let lastMs = 0;
  return {
    frame(now: number, practice: boolean) {
      const eye = s.scene.activeCamera!.globalPosition;
      const distance = Math.hypot(
        eye.x - build.mesh.position.x,
        eye.y - goal.y,
        eye.z - build.mesh.position.z,
      );
      const { frame, breakLabel, cut } = show.time(now, distance, practice);
      const at = replay.seek(frame);
      const loud = info.shots.some(
        a => frame >= a.frame - 18 && frame <= a.frame + (a.goal ? 100 : 22),
      );
      fans.frame(now, loud);
      if (!practice) audio.frame(now, frame, distance, loud, cut);
      signs(
        frame,
        practice
          ? 'Тренування'
          : breakLabel || (cut ? 'Повтор' : at.estimated ? 'Реконструкція' : ''),
        frame >= finish,
      );
      crowd.mesh.setEnabled(!practice && !breakLabel);
      ball.visible(!practice && !breakLabel);
      if (practice || breakLabel) {
        crowd.shadows.setRows(0);
        return;
      }
      motion.seek(frame);
      if (unpack && unpack()) unpack = undefined;
      const detail = data.nearReady && (cut || distance < 53);
      let changed = detail !== near;
      near = detail;
      const dt = Math.min(0.1, (now - lastMs) / 1000);
      lastMs = now;

      const centre = toWorld(goal, at);
      const floor = grass(centre.x, centre.z) - goal.y;
      ball.ball({ ...at, up: floor + Math.max(BALL_M, at.up) }, floor);
      show.aim(at.along, at.across, goal.y + floor + Math.max(BALL_M, at.up));
      players.forEach((player, row) => {
        const { pose, limbs, look } = player;
        const p = replay.player(row);
        if (player.id !== p.row) {
          changed = true;
          player.id = p.row;
          const person = info.players[p.row]!;
          const kit = info.teams[person.team]!.kit;
          const keeper = person.role === 'GK';
          look.palette[1] = keeper
            ? person.team
              ? 0x25bf82
              : 0x00ace0
            : parseInt(kit.jersey_color.slice(1), 16);
          look.palette[2] = keeper ? look.palette[1]! : person.team ? 0xffffff : 0x171921;
          look.pattern = 100 + person.number;
          look.patternColor = parseInt(kit.number_color.slice(1), 16);
          crowd.setLook(row, look, shape);
        }
        const yaw = Math.atan2(goal.ox, goal.oz) + motion.apply(frame, p.row, limbs, p.yaw);
        const { x, z } = toWorld(goal, p);
        pose.x = x;
        pose.z = z;
        pose.y = grass(x, z);
        pose.root[1] = Math.sin(yaw / 2);
        pose.root[3] = Math.cos(yaw / 2);
        pose.timeS += dt;
        pose.run = Math.min(1, Math.max(0, p.speed - RUN_MPS));
        pose.walk = Math.min(1 - pose.run, p.speed);
        advanceGait(rig, pose, p.speed * dt);
        writeCrowdPose(rig, pose, crowd.rows, row * ROW_FLOATS);
        crowd.setGround(row, x, pose.y + 0.01, z, 0.38);
      });
      if (changed) list();
      crowd.uploadRows(0, COUNT);
      crowd.shadows.setSun(s.lighting.sun.direction, s.params.time === 'day' ? 1 : 0.4);
      crowd.shadows.setRows(COUNT);
      crowd.shadows.setEye(s.scene.activeCamera!.globalPosition);
    },
    dispose() {
      show.dispose();
      audio.dispose();
      fans.dispose();
      build.dispose();
      crowd.dispose();
      ball.dispose();
    },
  };
}
