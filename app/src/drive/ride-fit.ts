import type { RideKind } from './ride-spots';

// Shared by the rig and the workshop. Distances forward of the rider, not world Z.
export const WHEEL_M: Record<RideKind, number> = {
  bicycle: 0.335,
  scooter: 0.112,
  ebike: 0.35,
  jog: 0.215,
  jawa: 0.315,
  karpaty: 0.292,
  ural: 0.345,
  harley: 0.335,
};
export const FRONT_M: Record<RideKind, number> = {
  bicycle: 0.78,
  scooter: 0.545,
  ebike: 0.78,
  jog: 0.705,
  jawa: 0.84,
  karpaty: 0.735,
  ural: 0.87,
  harley: 1.025,
};
export function handlebar(kind: RideKind) {
  const high = kind === 'harley';
  return {
    half: high ? 0.395 : kind === 'ural' ? 0.37 : 0.315,
    height: high ? 1.33 : kind === 'karpaty' ? 1.13 : 1.035,
    forward: high ? 0.34 : 0.465,
    pivot: kind === 'jog' ? 0.51 : 0.555,
  };
}
export const SIDECAR_M = 0.91;
