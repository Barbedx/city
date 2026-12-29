// Geometry and timing shared by the moving blades and the rain on the glass.
export const SPINDLE_M = 0.015;
export const CAR_RAD_PER_S = 4.82;
export const CAR_PHASE_GLSL = /* glsl */ `
float bladePhase(float t, float seed) {
  return t * ${CAR_RAD_PER_S} + 6.283 * fract(0.618 * seed);
}
float bladeSweep(float sweep, float wet) {
  return sweep * smoothstep(0.0, 0.45, wet);
}
`;

/** A single blade is identified by a zero reach on the passenger side. */
export function bladeLayout(screen: Float32Array) {
  const half = screen[4]!,
    rise = screen[5]!,
    sweep = screen[7]!;
  const reach = Math.min(0.907 * half, rise - 0.025);
  return {
    offset: sweep > 2 ? 0.019 : 0.039,
    park: sweep < 0 ? 1.44 : 0,
    left: sweep < 0 ? -0.91 * half : sweep > 2 ? 0 : -0.902 * half,
    reach: sweep < 0 ? rise - 0.04 : sweep > 2 ? Math.min(half, rise) - 0.026 : reach,
    right: 0.04 * half,
    second: sweep < 0 || sweep > 2 ? 0 : reach * 0.958,
  };
}

export const BUS_BLADE = {
  armM: 0.633,
  xM: 0.613,
  yM: 0.025,
  parkRad: 0.717,
  cycleS: 1.55,
  lowerM: 0.417,
  upperM: 0.505,
} as const;

// Two parallel radial blades on vans, rather than a coach's upright links.
export const VAN_BLADE = {
  spacingM: 0.85,
  reachM: 0.832,
  pivotM: 0.037,
  parkRad: 0.042,
  sweepRad: 1.47,
} as const;
