// How one level of detail gives way to another: both are drawn for a moment and share the pixels.

/** Long enough that no frame shows a step, short enough that nobody watches it, s. */
export const LEVEL_TURN_S = 0.4;

/** 0 … 1, another for every pixel: the coming level has those below its share, the going the rest. */
export const LEVEL_NOISE_GLSL =
  'fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))';
