// Things of yards and streets: one draw for all of them. The number of the draw and of the
// instance lead to a slot, the slot to the place, turn and paint of the thing.
import { FRAME_GLSL } from '../../light/frame-block';
import { SKY_GLSL } from '../../light/light-glsl';
import { LOOK_KIND } from '../look-kinds';
import { LOOK_GLSL } from '../look-table';
import { FRAGMENT_HEAD } from '../shaders/fragment-kit';
import { varyings } from '../shaders/page-vertex';
import { FIRST_LAYER_UNIT } from '../texture-units';
import { PAINTED_BIT, PLACE_STEPS, UV_STEPS, WEAR } from './library-types';
import { CELL_M, LINE_THINGS, RECORD_TEXELS } from './thing-store';

export const THING_ATTRIBUTE = { place: 0, normal: 1, more: 2, uv: 3 } as const;
/** Slots of the list per line of its texture. */
export const LIST_WIDTH = 256;
/** Runs of one multi-draw: model and level. */
export const FIRSTS_WIDTH = 256;

export const THING_UNITS = {
  uRecords: FIRST_LAYER_UNIT,
  uList: FIRST_LAYER_UNIT + 1,
  uFirsts: FIRST_LAYER_UNIT + 2,
} as const;

/** The slot of an instance: its run starts at a place of the list that `uFirsts` knows. */
const SLOT_GLSL = `
uniform highp sampler2D uRecords;
uniform highp usampler2D uList;
uniform highp usampler2D uFirsts;
uniform ivec2 uEyeCell;  // cell of the eye
uniform vec3 uEyePlace;  // the eye in that cell, m
uniform int uRun;        // number of the draw where the driver does not count draws itself
int slotOf() {
#ifdef COUNTS_DRAWS
  int run = gl_DrawID;
#else
  int run = uRun;
#endif
  int at = int(texelFetch(uFirsts, ivec2(run, 0), 0).r) + gl_InstanceID;
  return int(texelFetch(uList, ivec2(at % ${LIST_WIDTH}, at / ${LIST_WIDTH}), 0).r);
}
vec4 recordAt(int slot, int texel) {
  return texelFetch(uRecords,
    ivec2((slot % ${LINE_THINGS}) * ${RECORD_TEXELS} + texel, slot / ${LINE_THINGS}), 0);
}
vec3 turned(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

const head = (body: string): string => `#version 300 es
#ifdef COUNTS_DRAWS
#extension GL_ANGLE_multi_draw : require
#endif
precision highp float;
precision highp int;
${body}`;

export const THING_VERTEX = head(`
layout(location = ${THING_ATTRIBUTE.place}) in vec4 aPlace;
layout(location = ${THING_ATTRIBUTE.normal}) in vec2 aNormal;
layout(location = ${THING_ATTRIBUTE.more}) in vec2 aMore;
layout(location = ${THING_ATTRIBUTE.uv}) in vec2 aUv;
uniform int uFirstLook;
${FRAME_GLSL}
${SLOT_GLSL}
#ifndef DEPTH_ONLY
${SKY_GLSL}
${LOOK_GLSL}
${varyings('out')}
#endif
void main() {
  int slot = slotOf();
  vec4 place = recordAt(slot, 0);
  vec4 turn = recordAt(slot, 1);
  vec4 more = recordAt(slot, 2);
  vec3 model = aPlace.xyz / ${PLACE_STEPS}.0;
  vec3 corner = turned(turn, model);
  vec2 cells = vec2(ivec2(more.xy) - uEyeCell) * ${CELL_M}.0;
  vec3 p = corner + (vec3(cells.x, 0.0, cells.y) + (place.xyz - uEyePlace));
  gl_Position = uViewProjection * vec4(p, 1.0);
#ifndef DEPTH_ONLY
  vec3 n = vec3(aNormal.x, 1.0 - abs(aNormal.x) - abs(aNormal.y), aNormal.y);
  if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0);
  n = normalize(turned(turn, n));
  int row = int(aPlace.w);
  if (row >= ${PAINTED_BIT}) row = place.w < 0.0 ? row - ${PAINTED_BIT} : int(place.w);
  Look look = lookAt(uFirstLook + row);
  vPlace = p;
  vNormal = n;
  // Every thing shows another part of the scan, and spots of its own.
  vUv = aUv * ${(32767 / UV_STEPS).toFixed(6)} + more.z * 13.0;
  vScan = vUv * look.repeats;
  vMore = vec4(aMore.x, model.y, more.z, aMore.y * 255.0);
  vAmbient = ambientLight(n);
  vTint = vec4(look.tint, look.layer);
  if (vMore.w > ${WEAR.paint}.0 - 0.5) {
    vTint.rgb *= vec3(aMore.x, aUv);
    vScan = (model.xy + model.z) * look.repeats;
    bool carved = vMore.w > ${WEAR.carved}.0 - 0.5;
    // The grain runs through the log: it needs the place in it.
    if (carved) vUv = model.xz;
    vMore.xw = vec2(1.0, carved ? ${WEAR.carved}.0 : 0.0);
  }
  vLook = vec4(look.rough, look.kind, look.relief, abs(aMore.y * 255.0 - ${WEAR.dry}.0) < 0.5 ? 1.0 : 0.0);
  vGlow = look.glow;
#endif
}`);

export const THING_FRAGMENT = `${FRAGMENT_HEAD}
/** Dark room behind a pane that mirrors the sky. */
vec3 pane(vec3 n, vec3 V) {
  vec3 R = reflect(-V, n);
  float share = 0.06 + 0.94 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return mix(vec3(0.02, 0.022, 0.025),
    mix(uBounce.rgb * 0.8, skyMirror(R, 0.0), smoothstep(0.02, 0.32, R.y)), share);
}
/** Milky skin of a greenhouse: plants behind its lower half, the sun shines through. */
vec3 film(Surface s, Site site, vec3 V) {
  float leaves = noise(vUv * vec2(3.1, 2.3)) * 0.6 + noise(vUv * 9.0) * 0.4;
  float high = smoothstep(0.35, 1.25, vMore.y - 0.7 * leaves);
  s.albedo = mix(mix(vec3(0.07, 0.15, 0.035), vec3(0.16, 0.26, 0.07), leaves), vec3(0.42, 0.47, 0.44), 0.3 + 0.7 * high);
  s.rough = 0.35;
  vec3 light = litSurface(s.albedo, s.rough, s.f0, vPlace, s.normal, vAmbient, site, s.shade);
  float share = 0.5 * pow(1.0 - max(dot(s.normal, V), 0.0), 4.0);
  return mix(light + 0.4 * s.albedo * vAmbient, skyMirror(reflect(-V, s.normal), 0.3), share);
}
/**
 * A log that stands outside for years: rings about its pith, fibres along it, cracks from the pith
 * out, grey where the sun is, moss at the foot. Everything is cut out of one solid, so the pattern
 * goes on around every corner of the figure.
 */
void grain(inout Surface s, float distance) {
  vec3 p = vec3(vUv.x, vMore.y, vUv.y);
  float seed = vMore.z * 40.0;
  // Fine lines leave before they are thinner than two pixels.
  float fine = 1.0 - smoothstep(2.0, 7.0, distance);
  float middle = 1.0 - smoothstep(7.0, 24.0, distance);
  vec2 q = p.xz + 0.035 * vec2(noise(vec2(p.y * 2.3, seed)), noise(vec2(p.y * 1.9, seed + 7.0)));
  float ring = sin(length(q) * 270.0 + 5.0 * noise(q * 9.0 + seed));
  vec2 lean = p.y * vec2(1.7, -1.3);
  float fibre = noise(q * 190.0 + lean) - 0.5;
  float strand = noise(q * 55.0 + lean + seed) - 0.5;
  float hair = noise(q * 430.0 + lean * 3.0) - 0.5;
  float close = 1.0 - smoothstep(1.0, 3.0, distance);
  s.albedo *= 1.0 + middle * (0.13 * ring + 0.5 * strand) + fine * 0.62 * fibre + close * 0.6 * hair;
  float crack = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float a = seed + k * 1.75 + 0.22 * noise(vec2(p.y * 3.0, seed + k)) ;
    vec2 way = vec2(cos(a), sin(a));
    float open = 0.007 * smoothstep(0.42, 0.75, noise(vec2(p.y * 1.9 + k * 5.0, seed)));
    float off = abs(dot(q, vec2(-way.y, way.x))) + 0.004 * fibre;
    crack = max(crack, step(0.02, dot(q, way)) * (1.0 - smoothstep(0.5 * open, open + 0.001, off)));
  }
  float patches = noise(p.xy * 3.1 + p.z * 2.3 + seed);
  float grey = 0.55 * smoothstep(0.25, 0.8, patches + 0.35 * s.normal.y);
  s.albedo = mix(s.albedo, vec3(1.12, 1.1, 1.05) * dot(s.albedo, vec3(0.34, 0.45, 0.21)), grey);
  float moss = smoothstep(0.42, 0.8, noise(p.xy * 7.0 + p.z * 6.0 + seed) + 0.45 * (1.0 - smoothstep(0.0, 0.5, p.y)) - 0.2);
  s.albedo = mix(s.albedo, vec3(0.055, 0.07, 0.022), 0.5 * moss);
  s.albedo *= 1.0 - 0.82 * crack * (0.35 + 0.65 * middle);
  s.rough = 0.93;
#ifndef LEAN
  // A groove between two fibres turns the light a little.
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), s.normal) + vec3(1e-4, 0.0, 0.0));
  s.normal = normalize(s.normal + T * (fine * 0.55 * fibre + middle * 0.35 * strand + close * 0.5 * hair));
#endif
}
#ifndef LEAN
/** Rust on steel, grey wood where the paint has gone: in patches, more of both near the ground. */
void wear(inout Surface s, float amount) {
  float spots = 0.6 * noise(vUv * vec2(9.0, 6.0)) + 0.4 * noise(vUv * 37.0);
  float low = 1.0 - smoothstep(0.0, 0.6, vMore.y);
  // Some owners paint every spring, some never do.
  float age = 0.1 * (vMore.z - 0.5);
  if (vMore.w < ${WEAR.metal}.5) {
    float rust = smoothstep(0.74, 0.8, spots + 0.13 * low + age) * amount;
    // Brown water runs down from every spot.
    float run = smoothstep(0.6, 0.85, noise(vUv * vec2(24.0, 1.6))) * smoothstep(0.5, 0.75, spots + age);
    s.albedo *= mix(vec3(1.0), vec3(0.72, 0.55, 0.42), 0.45 * run * amount);
    s.albedo = mix(s.albedo, vec3(0.13, 0.052, 0.022) * (0.6 + 0.8 * spots), 0.9 * rust);
    s.rough = mix(s.rough, 0.95, rust);
  } else {
    float bare = smoothstep(0.72, 0.8, spots + 0.09 * low + age) * amount;
    s.albedo = mix(s.albedo, vec3(0.2, 0.17, 0.135), 0.75 * bare);
  }
}
#endif

void main() {
  float distance = length(vPlace);
  vec3 V = -vPlace / distance;
  vec3 P = vPlace + uEye.xyz;
  Surface s = Surface(vec3(0.0), vLook.x, normalize(gl_FrontFacing ? vNormal : -vNormal), vMore.x, vec3(0.04));
  Site site = siteAt(P, s.normal);
  if (int(vLook.y + 0.5) == ${LOOK_KIND.glass}) {
    vec3 seen = vMore.w > ${WEAR.wood}.5 ? film(s, site, V) : pane(s.normal, V);
    colour = vec4(display(throughAir(seen + vGlow, vPlace)), 1.0);
    return;
  }
  vec4 scan = texture(uColours, vec3(vScan, vTint.a));
  s.albedo = scan.rgb * vTint.rgb;
  s.shade *= scan.a;
  if (vMore.w > ${WEAR.carved}.0 - 0.5) grain(s, distance);
#ifndef LEAN
  if (distance < uMisc.y) {
    if (vMore.w > 0.5 && vMore.w < ${WEAR.film}.0) wear(s, 1.0 - smoothstep(uMisc.y * 0.5, uMisc.y, distance));
    addRelief(s, vScan, vTint.a, vLook.z, distance);
  }
#endif
  // Rain throws earth at what stands on it.
  s.albedo *= mix(0.78, 1.0, smoothstep(0.0, 0.25, vMore.y));
  winterDone = vLook.w > 0.5;
  colour = finish(s, site, vGlow);
}`;
