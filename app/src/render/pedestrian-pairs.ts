import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { openHand } from './avatars/meal-grip';
import {
  contactSeconds,
  pairContact,
  type ContactKind,
} from '../../../packages/humans/babylon/pair-contact.js';
import type { CrowdPose } from './avatars/crowd-pose';
import type { SimPed } from './pedestrian-sim';
import { pedestrianHeight } from './pedestrian-place';
import { personRoll, type Habit } from './pedestrian-traits';

const up = new Vector3(0, 1, 0);
const ahead = new Vector3(0, 0, 1);
const palms = [openHand(false, up, ahead), openHand(true, up, ahead)];
const shake = openHand(false, ahead, new Vector3(1, 0, 0));
const greetings = ['handshake', 'highFive', 'hug'] as const;
export interface Companion {
  ped: SimPed;
  habit: Habit;
}

function available(ped: SimPed, habit: Habit): boolean {
  return (
    (habit === 'plain' || habit === 'headphones' || habit === 'backpack') &&
    !ped.sitting &&
    !ped.deed &&
    !ped.knock &&
    !ped.running &&
    !ped.hurryS &&
    !ped.mood.waveS
  );
}

// Both figures make the same decision, even when distance LOD samples them on different frames.
export function pedestrianPair(ped: SimPed, habit: Habit, companion: Companion | undefined) {
  const other = companion?.ped;
  const company = ped.mood.company;
  if (
    !other ||
    company === 'none' ||
    other.mood.company !== company ||
    other.mood.partner !== ped.id ||
    ped.mood.partner !== other.id ||
    !available(ped, habit) ||
    !available(other, companion.habit)
  )
    return;
  const dx = other.x - ped.x,
    dz = other.z - ped.z,
    y = other.y - ped.y;
  const gap = Math.hypot(dx, dz);
  if (Math.abs(y) > 0.12 || gap < 0.46 || gap > 1.12) return;
  const first = ped.id < other.id;
  const seed = Math.min(ped.id, other.id);
  const sin = -Math.sin(ped.yaw),
    cos = -Math.cos(ped.yaw);
  const x = dx * cos - dz * sin,
    z = dx * sin + dz * cos;
  const back = dx * Math.sin(other.yaw) + dz * Math.cos(other.yaw);
  let kind: ContactKind, t: number;
  if (company === 'walk') {
    if (
      !ped.walking ||
      !other.walking ||
      gap > 0.8 ||
      Math.abs(z) > 0.17 ||
      Math.abs(back) > 0.17 ||
      Math.cos(ped.yaw - other.yaw) < 0.95 ||
      personRoll(seed, 73) >= 0.5
    )
      return;
    kind = 'linked';
    t = Math.min(ped.distanceWalked, other.distanceWalked);
  } else {
    if (ped.walking || other.walking || Math.min(z, back) < gap * 0.985) return;
    // One greeting before the pair parts, using their shared countdown, not the render clock.
    t = contactSeconds + 1 - Math.min(ped.mood.waitS, other.mood.waitS);
    if (t < 0 || t > contactSeconds) return;
    kind = greetings[Math.floor(personRoll(seed, 74) * greetings.length)]!;
  }
  const height = pedestrianHeight(ped.variantId);
  const otherHeight = pedestrianHeight(other.variantId);
  if (kind === 'hug' && Math.abs(height - otherHeight - y) > 0.3) kind = 'highFive';
  const contact = pairContact(kind, t, height, otherHeight, x, y, z, first);
  // With an explicit wrist rotation the solver expects the wrist, not the palm centre.
  const wrist = 0.043 * height;
  if (kind === 'highFive') {
    contact.target.y -= wrist;
    contact.target.z -= 0.018;
    Object.assign(contact.target, { grip: palms[first ? 0 : 1] });
  } else if (kind === 'handshake') {
    contact.target.z -= wrist;
    Object.assign(contact.target, { grip: shake });
  }
  return { kind, contact, sin, cos };
}

export function applyPedestrianPair(pose: CrowdPose, pair: ReturnType<typeof pedestrianPair>) {
  pose.target = pair?.contact.target;
  pose.secondTarget = pair?.contact.secondTarget;
  if (!pair) return;
  const { contact, sin, cos } = pair;
  pose.x += sin * contact.forward + cos * contact.lateral;
  pose.z += cos * contact.forward - sin * contact.lateral;
}
