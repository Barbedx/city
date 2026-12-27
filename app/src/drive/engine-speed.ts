// Shared by the instrument cluster, road audio and HUD.
export const GEAR_IDLE_MPS = 0.2;
export const DIAL_LIMIT_KMH = 200;

const UPSHIFT_MPS = [9, 16, 25, 36, 48];
const PULSE_HZ_PER_MPS = [15, 8.3, 5.3, 3.7, 2.8, 2.2];
/** Four-stroke pulse rate. Approximate successive automatic ratios by road speed. */
export function engineHz(speed: number, mass: number, load: number): number {
  const pace = Math.abs(speed);
  let gear = 0;
  while (gear < UPSHIFT_MPS.length && speed > UPSHIFT_MPS[gear]!) gear++;
  const ratio = PULSE_HZ_PER_MPS[gear]!;
  const scale = Math.max(0.65, Math.min(1.12, Math.sqrt(1400 / mass)));
  return scale * Math.min(200, 28 + load * 12 + pace * ratio);
}

export function engineLoad(speed: number, throttle?: number): number {
  // Seated passengers receive velocity only. Estimate the same cruising
  // load as the shared passing-engine voice.
  if (throttle === undefined) return Math.abs(speed) < 0.1 ? 0 : 0.3;
  return speed * throttle >= 0 ? Math.abs(throttle) : 0;
}
