import type { StadiumBuild } from './stadium-build';
import type { CrowdData } from './avatars/crowd-data';
import { rigOf } from './avatars/crowd-data';
import { createCrowdRenderer, ROW_FLOATS } from './avatars/crowd-renderer';
import { levelOf } from './avatars/crowd-format';
import { createCrowdPose, createCrowdRig, writeCrowdPose } from './avatars/crowd-pose';
import type { PeopleClips } from './avatars/people-clips';
import { PEOPLE_VARIANTS } from './avatars/people-variants';
import { dress } from './avatars/crowd-wardrobe';

export function stadiumFans(build: StadiumBuild, data: CrowdData, clips: PeopleClips) {
  const variants = PEOPLE_VARIANTS.filter(
    v => v.shape === 'manSlim' || v.shape === 'womanSlim' || v.shape === 'manFull',
  );
  const rigs = new Map<number, ReturnType<typeof createCrowdRig>>();
  const crowd = createCrowdRenderer(build.mesh.getScene(), data, {
    name: 'ped-crowd-fans',
    rows: 480,
  });
  const seats: (() => void)[] = [];
  const angle = build.mesh.rotation.y;
  let roar = false,
    clock = 0;
  crowd.beginList();
  for (const j of [-1, 1])
    for (let r = 0; r < (j === 1 ? 7 : 5); r++)
      for (let block = -2; block <= 2; block++)
        for (let col = 0; col < 8; col++) {
          const row = seats.length;
          const seed = (row * 197 + 113) % 809;
          const variant = variants[seed % variants.length]!;
          const index = data.manifest.shapes.findIndex(s => s.key === variant.shape);
          const shape = data.manifest.shapes[index]!;
          if (!rigs.has(index)) rigs.set(index, createCrowdRig(rigOf(data, index), clips));
          const rig = rigs.get(index)!;
          const pose = createCrowdPose();
          const look = dress(
            {
              id: seed,
              variant,
              look: seed % 2 ? 'a' : 'b',
              habit: 'plain',
              running: false,
              evening: false,
            },
            shape,
          );
          if (seed % 4 === 0) look.palette[1] = j === 1 ? 0xff8000 : 0x8850d1;
          crowd.setLook(row, look, shape);
          for (const part of look.parts) crowd.add(levelOf(shape.parts[part]!, 2), row);
          const { x, z } = build.point(
            block * 12 + (col - 3.5) * 1.35 + ((seed % 5) - 2) * 0.12,
            j * (build.wide + 4.8 + r * 0.91),
          );
          pose.x = x;
          pose.z = z;
          pose.y = build.mesh.position.y + 0.56 + r * 0.44;
          pose.scale = variant.heightM / shape.heightM;
          const yaw = angle + (j === 1 ? Math.PI : 0) + ((seed % 7) - 3) * 0.08;
          pose.root[1] = Math.sin(yaw / 2);
          pose.root[3] = Math.cos(yaw / 2);
          seats.push(() => {
            pose.act = roar ? (seed % 3 ? 'cheer' : 'wave_both') : seed % 7 ? 'sit_bench' : 'clap';
            pose.actWeight = 1;
            pose.actS = clock + seed * 0.235;
            writeCrowdPose(rig, pose, crowd.rows, row * ROW_FLOATS);
          });
        }
  crowd.endList();
  let next = 0,
    group = 0;
  return {
    frame(now: number, loud: boolean) {
      if (now < next && loud === roar) return;
      clock = now / 1000;
      const all = next === 0 || loud !== roar;
      roar = loud;
      next = now + (loud ? 65 : 130);
      const from = all ? 0 : 120 * (group++ % 4),
        to = all ? seats.length : from + 120;
      for (let i = from; i < to; i++) seats[i]!();
      crowd.uploadRows(from, to);
    },
    dispose: () => crowd.dispose(),
  };
}
