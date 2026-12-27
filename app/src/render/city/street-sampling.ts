// Paint, glass and wet paving share one picture of the street.
import { TONE_BEND } from '../light/tone';
import type { GlProgram } from './gl-program';
import type { StreetReflection } from './street-reflection';
import { FIRST_LAYER_UNIT } from './texture-units';

export const STREET_UNITS = {
  uStreetNow: FIRST_LAYER_UNIT + 3,
  // Units 16 and 17 hold land and stars.
  uStreetPrior: FIRST_LAYER_UNIT + 6,
} as const;

export function bindStreet(
  gl: WebGL2RenderingContext,
  program: GlProgram,
  street: StreetReflection,
  capturing = false,
) {
  const { current, previous } = street;
  gl.activeTexture(gl.TEXTURE0 + STREET_UNITS.uStreetNow);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, current.texture);
  gl.activeTexture(gl.TEXTURE0 + STREET_UNITS.uStreetPrior);
  // The destination is attached to the framebuffer for a capture. Neither
  // sampler may refer to it, even when the fragment takes the sky-only path.
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, capturing ? current.texture : previous.texture);
  const at = current.eye,
    from = previous.eye;
  gl.uniform4f(
    program.uniform('uStreetAt'),
    at[0]!,
    at[1]!,
    at[2]!,
    +(current.ready && !capturing),
  );
  gl.uniform4f(program.uniform('uStreetFrom'), from[0]!, from[1]!, from[2]!, street.blend);
}

export const STREET_GLSL = `
uniform highp samplerCube uStreetNow;
uniform highp samplerCube uStreetPrior;
uniform vec4 uStreetAt, uStreetFrom;

// Keep window frames and branches put across the width of the car. Estimate their
// distance as one street width. Filter the paint more than the glass.
vec3 streetMirror(vec3 d, vec3 P, vec3 sky, float rough) {
  float lod = log2(1.0 + 175.0 * rough * rough);
  vec4 hit = textureLod(uStreetNow, d + (P-uStreetAt.xyz) / 22.0, lod);
  if (uStreetFrom.w < 1.0) {
    vec4 old = textureLod(uStreetPrior, d + (P-uStreetFrom.xyz) / 22.0, lod);
    hit = mix(old,hit,uStreetFrom.w);
  }
  // The scene shaders output sRGB against transparent black. Recover the linear
  // light of the visible portion before combining it with the unoccluded sky.
  vec3 c = min(hit.rgb / max(hit.a, 0.001), 1.0);
  vec3 t = c * (c * (c * 0.305306 + 0.682171) + 0.012523);
  return mix(sky, t / (1.0 - t * ${TONE_BEND}), hit.a);
}
`;
