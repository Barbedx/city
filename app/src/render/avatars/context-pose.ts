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

/** The hand targets stay on the lip as the body rises. One knee comes up
 * first, followed by the trailing leg as the hands push off. */
export function mantlePose(
  pose: CrowdPose,
  contact: import('../../drive/context/mantle').MantlePose,
) {
  const { phase: t, up, forward } = contact;
  const ease = (start: number, end: number) => {
    const f = Math.min(1, Math.max(0, (t - start) / (end - start)));
    return f * f * (3 - 2 * f);
  };
  const weight = ease(0.04, 0.23) * (1 - ease(0.62, 0.79));
  const knee = ease(0.3, 0.62) * (1 - ease(0.69, 0.99));
  const trail = ease(0.54, 0.77) * (1 - ease(0.8, 1));
  pose.actWeight = pose.pastWeight = pose.walk = pose.run = 0;
  pose.stoop = 0.22 * weight + 0.72 * knee;
  pose.y = -(0.25 * knee + 0.1 * trail) * pose.scale;
  const hand = (left: boolean) => ({
    left,
    weight,
    x: (left ? 0.22 : -0.22) * pose.scale,
    y: up - pose.y + 0.04,
    z: forward,
  });
  pose.target = hand(false);
  pose.secondTarget = hand(true);
  pose.tuck = 0.92 * trail;
  pose.leadKnee = 1.47 * knee;
}
