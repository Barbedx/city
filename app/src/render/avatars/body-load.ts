// Stylised locomotion, not a medical estimate. Strength and mass are authored together with the
// body morphs in cast.ts. One profile per variant, shared by every instance, no physics bodies.
import type { PeopleVariant } from './people-variants';
import { BONE } from './people-bones';

export interface BodyLoad {
  age: number;
  extraKg: number;
  stride: number;
  pace: number;
  stanceM: number;
  sway: number;
  breathRad: number;
}

const profiles = new WeakMap<PeopleVariant, BodyLoad>();
export function loadOf(variant: PeopleVariant): BodyLoad | undefined {
  const cached = profiles.get(variant);
  if (cached) return cached;
  const profile = buildProfile(variant);
  if (profile) profiles.set(variant, profile);
  return profile;
}

function buildProfile({ shape, heightM }: PeopleVariant): BodyLoad | undefined {
  const elder = shape.startsWith('elder');
  if (elder || shape.startsWith('old')) {
    return {
      age: elder ? 81 : 70,
      extraKg: 0,
      stride: elder ? 0.71 : 0.81,
      pace: elder ? 0.9 : 1,
      stanceM: 0.012,
      sway: 1.08,
      breathRad: 0.012,
    };
  }
  if (!shape.endsWith('Heavy')) return;
  const tall = heightM > (shape === 'manHeavy' ? 1.76 : 1.65);
  const extraKg = tall ? 30 : 22;
  // A share of added load per reference body mass, offset by the stronger leg morph.
  const effort = extraKg / (22 * heightM ** 2) / (shape === 'manHeavy' ? 1.16 : 1.09);
  return {
    age: tall ? 49 : 44,
    extraKg,
    stride: 1 - 0.32 * effort,
    pace: 1 - 0.38 * effort,
    stanceM: 0.076 * effort,
    sway: 1 + effort,
    breathRad: 0.035 * effort,
  };
}

/** Wider support under the hips and clearance past the torso for the upper arms. */
export function support(local: Float32Array, { stanceM }: BodyLoad): void {
  local[3 * BONE.thigh_l]! += stanceM;
  local[3 * BONE.thigh_r]! -= stanceM;
  local[3 * BONE.upperarm_l]! += stanceM * 0.7;
  local[3 * BONE.upperarm_r]! -= stanceM * 0.7;
}
