// Motor and reduction gear, tuned by ear for the game's EVs. The shaft follows wheel
// speed through acceleration, coasting and regenerative braking without gear changes.
const SILENT_BELOW_MPS = 0.6;
const FULL_AT_MPS = 2.8;
const BASE_HZ = 180;
const HZ_PER_MPS = 22;
const CRUISE_MPS = 24;
const REVERSE_GAIN = 0.0025;

type Profile = readonly [pitch: number, carrierOrder: number, gearGain: number];
const DEFAULT: Profile = [1, 2.52, 0.22];
const MOTORS = new Map<string, Profile>([
  ['inster', [1.05, 2.44, 0.19]],
  ['enyaq', [0.94, 2.25, 0.26]],
  ['microlino', [1.24, 2.71, 0.32]],
  ['smart', [1.13, 2.59, 0.23]],
  ['cybertruck', [0.78, 2.32, 0.4]],
]);

export interface ElectricNote {
  hz: number;
  level: number;
  carrierOrder: number;
  carrierGain: number;
  gearGain: number;
}

export function electricNote(
  model: string | undefined,
  speed: number,
  throttle: number,
): ElectricNote | undefined {
  const pace = Math.abs(speed);
  if (pace < SILENT_BELOW_MPS) return;
  const [pitch, carrierOrder, gearGain] =
    MOTORS.get(model?.replace(/^hero\//, '') ?? '') ?? DEFAULT;
  const motion = Math.min(1, (pace - SILENT_BELOW_MPS) / (FULL_AT_MPS - SILENT_BELOW_MPS));
  const torque = Math.min(1, Math.abs(throttle));
  const braking = speed * throttle < 0;
  const pull = braking ? 0 : torque;
  const regen = braking ? torque : 0;
  const reverse = speed < 0 ? REVERSE_GAIN : 0;
  return {
    hz: (BASE_HZ + pace * HZ_PER_MPS) * pitch,
    level:
      motion *
      (0.005 + 0.006 * Math.min(1, pace / CRUISE_MPS) + 0.006 * pull + 0.002 * regen + reverse),
    carrierOrder,
    carrierGain: 0.12 + 0.22 * pull + 0.38 * regen,
    gearGain: gearGain * (1.0 + pull * 0.4 - regen * 0.25),
  };
}
