// The contact plane belongs to physics. Compensate for the authored pelvis travel, then
// plant both shoes on the local floor once, only for figures seen close up.
import type { Sitting } from '../../drive/context/sit';
import { changeAct, type CrowdPose, type CrowdRig } from './crowd-pose';
import { clipPlace, hasClip } from './people-clips';
import { seatedLegs } from './seat-pose';

const HIP_PAD_M = 0.09;
const ADULT_HIP_M = 0.85;
const contacts = new WeakMap<CrowdPose, { height: number; hip: number; lift: number }>();

export function contactPose(
  rig: CrowdRig,
  pose: CrowdPose,
  sitting: Sitting | null | undefined,
  near: boolean,
) {
  if (!sitting || !hasClip(rig.clips, 'sit_bench')) {
    if (contacts.delete(pose)) delete pose.legs;
    return;
  }
  const { share, height, dangling } = sitting;
  const hip = rig.hipM * pose.scale;
  let contact = contacts.get(pose);
  if (!contact || contact.height !== height || contact.hip !== hip) {
    const lift =
      height + (HIP_PAD_M * hip) / ADULT_HIP_M - (1 + clipPlace(rig.clips, 'sit_bench', 0).y) * hip;
    contacts.set(pose, (contact = { height, hip, lift }));
    delete pose.legs;
  }
  if (pose.act !== 'sit_bench') changeAct(pose, 'sit_bench');
  pose.actWeight = share;
  pose.pastWeight = pose.tuck = pose.walk = pose.run = 0;
  pose.y += contact.lift * share;
  if (near && share === 1 && !dangling) pose.legs ??= seatedLegs(-contact.lift, pose.scale, false);
  else delete pose.legs;
}
