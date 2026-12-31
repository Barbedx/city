// Smoke over the chimneys of private houses in winter: soft puffs that rise, lean with the wind and
// thin out. All plumes are one draw; the shader moves them, the processor only picks the nearest.
import type { Scene } from '@babylonjs/core/scene';
import { seasonNow } from '../../../season/state';
import { FRAME, FRAME_GLSL } from '../../light/frame-block';
import { NOISE_GLSL, SKY_GLSL } from '../../light/light-glsl';
import type { Quality } from '../../quality-levels';
import { createLateProgram, type CityContext, type CityLayer } from '../city-layer';
import { WIND_DIRECTION, WIND_GLSL } from '../wind-glsl';
import { pickPlumes, PLUME_FLOATS, smokingChimneys, type Chimney } from './chimneys';

interface SmokeLevel {
  /** Plumes at once. */
  plumes: number;
  /** Puffs of one plume. */
  puffs: number;
  /** End of sight, m. Inside the reach of the detailed tiles, which know the chimneys. */
  reach: number;
}
export const SMOKE: Readonly<Record<Quality, SmokeLevel>> = {
  low: { plumes: 12, puffs: 9, reach: 150 },
  medium: { plumes: 24, puffs: 12, reach: 220 },
  high: { plumes: 40, puffs: 16, reach: 280 },
};
/** The list of chimneys around the eye is made anew after this way, m. */
const REFILL_M = 15;
/** Plumes that come or go per second when the governor changes their number. */
const PLUMES_PER_S = 4;
/** Darkness of the sky at which everybody is at home, `SkyHour.night`. */
const EVENING_AT = 0.35;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aMouth; // place, strength
layout(location = 1) in float aSeed;
uniform float uPuffs;
${FRAME_GLSL}
${SKY_GLSL}
${WIND_GLSL}
out vec2 vAt;
out vec2 vGrain;
out vec4 vSmoke;
float chance(float n) { return fract(sin(aSeed * 91.7 + n * 47.3) * 4375.85); }
/** The way of the smoke from the mouth, age 0..1. */
vec3 wayAt(float age, float blown) {
  float rise = mix(4.5, 8.5, chance(1.0)) * (1.0 - exp(-1.7 * age)) * 1.22;
  float lean = mix(7.0, 12.0, chance(2.0)) * blown * age * (0.3 + 0.7 * age);
  float sway = sin(age * 6.0 - uEye.w * 0.6 + aSeed * 40.0) * 0.7 * age;
  vec2 wind = vec2(${WIND_DIRECTION.join(', ')});
  vec2 flat_ = wind * lean + vec2(-wind.y, wind.x) * sway;
  return vec3(flat_.x, rise, flat_.y);
}
void main() {
  int puff = gl_VertexID / 6;
  int k = gl_VertexID % 6;
  vec2 corner = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : -1.0, k == 2 || k == 4 || k == 5 ? 1.0 : -1.0);
  // Whole turns in the 1000 s after which the clock of the frame starts again.
  float turns = floor(mix(85.0, 115.0, chance(3.0)));
  float place = (float(puff) + chance(4.0)) / uPuffs;
  float clock = uEye.w * turns / 1000.0 + place;
  float age = fract(clock);
  float own = fract(sin(float(puff) * 12.99 + floor(clock) * 3.7 + aSeed * 78.2) * 437.58);
  // A gust reaches the smoke that has left the chimney long ago as it was then.
  float blown = 0.55 + 1.1 * gustAt(aMouth.xz, uEye.w - age * 4.0);
  vec3 way = wayAt(age, blown);
  vec3 along = (wayAt(age + 0.02, blown) - way) * (50.0 / uPuffs);
  float size = mix(0.22, 1.5, pow(age, 0.85)) * mix(0.85, 1.2, own);
  vec3 middle = aMouth.xyz + way - uEye.xyz;
  // Longer along its way than across: the puffs join into one thread over the mouth.
  vec2 seen = vec2(dot(along, uRight.xyz), dot(along, uUp.xyz));
  vec3 v = middle + (uRight.xyz * corner.x + uUp.xyz * corner.y) * size
    + along * 0.75 * dot(seen / max(length(seen), 1e-3), corner);
  vAt = corner;
  vGrain = corner * (0.8 + age) + vec2(own * 37.0, float(puff) * 5.3 - uEye.w * 0.12);
  float thick = mix(0.5, 1.0, chance(5.0)) * (0.82 + 0.18 * sin(uEye.w * 0.11 + aSeed * 60.0));
  float alpha = aMouth.w * thick * smoothstep(0.0, 0.02, age) * pow(1.0 - age, 1.6)
    * smoothstep(1.0, 5.0, length(middle));
  // Thin smoke has no dark side: the sky and a share of the sun light all of it alike.
  vec3 light = ambientLight(vec3(0.0, 0.6, 0.0)) + uSunLight.rgb * 0.28;
  vec3 tint = mix(vec3(0.60, 0.62, 0.66), vec3(0.78, 0.78, 0.77), chance(6.0));
  // Fresh smoke is thick and darker: it shows against snow. Under a grey sky, and against the pale
  // one of the evening, all of it is darker than what is behind.
  float pale = max(uBounce.w, 1.0 - abs(uSun.w - ${EVENING_AT}) / ${EVENING_AT}) * (1.0 - smoothstep(0.45, 0.8, uSun.w));
  float dense = mix(0.62, 1.0, smoothstep(0.0, 0.45, age)) * mix(1.0, 0.6, pale);
  vSmoke = vec4(display(throughAir(light * tint * dense, middle)), alpha);
  gl_Position = alpha > 0.004 ? uViewProjection * vec4(v, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
in vec2 vGrain;
in vec4 vSmoke;
out vec4 colour;
${NOISE_GLSL}
void main() {
  float rim = max(1.0 - dot(vAt, vAt), 0.0);
  float grain = noise(vGrain * 1.7);
#ifndef LEAN
  grain = grain * 0.65 + noise(vGrain * 4.1 + 7.0) * 0.35;
#endif
  float alpha = vSmoke.a * rim * rim * smoothstep(0.1, 0.75, grain + rim * 0.35);
  colour = vec4(vSmoke.rgb * alpha, alpha);
}`;

export interface SmokeLayer extends CityLayer {
  /** Mouths of the chimneys of a tile (`findChimneys`), null when it went away. */
  setTile(id: string, mouths: Float32Array | null): void;
  /** Plumes in the last frame. */
  readonly plumes: number;
}

/** @param allowed The player wants smoke: asked every frame. */
export function createSmokeLayer(
  scene: Scene,
  context: CityContext,
  quality: Quality,
  allowed: () => boolean,
): SmokeLayer {
  const { gl, raw, frame, features } = context;
  const level = SMOKE[quality];
  const program = createLateProgram(context, {
    name: 'chimney smoke',
    vertex: VERTEX,
    fragment: FRAGMENT,
  });
  const tiles = new Map<string, Chimney[]>();
  let near: Chimney[] = [];
  let stale = true;
  let lastX = Infinity;
  let lastZ = Infinity;
  let wanted = level.plumes;
  let most = level.plumes;
  let last = 0;
  let count = 0;
  const shown = (): boolean => seasonNow.winter && allowed();
  /** The town was drawn in this frame, so its smoke may follow. */
  let due = false;
  const plumes = new Float32Array((level.plumes + 1) * PLUME_FLOATS);
  const buffer = gl.createBuffer();
  const vertices = gl.createVertexArray();
  raw(() => {
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, plumes.byteLength, gl.DYNAMIC_DRAW);
    for (const [place, size, at] of [
      [0, 4, 0],
      [1, 1, 16],
    ] as const) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, PLUME_FLOATS * 4, at);
      gl.vertexAttribDivisor(place, 1);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  });
  features.add({
    name: 'дим із димарів',
    priority: 14,
    steps: 2,
    savesMs: 0.1,
    apply: step => void (wanted = Math.floor(level.plumes / 2 ** step) * Number(step < 2)),
  });

  function gather(x: number, z: number): void {
    if (!stale && Math.hypot(x - lastX, z - lastZ) < REFILL_M) return;
    stale = false;
    lastX = x;
    lastZ = z;
    const reach = level.reach + REFILL_M;
    near = [...tiles.values()].flatMap(sites =>
      sites.filter(site => Math.hypot(site.x - x, site.z - z) < reach),
    );
  }

  const draw = (): void => {
    frame.bind();
    gl.useProgram(program.program);
    gl.uniform1f(program.uniform('uPuffs'), level.puffs);
    gl.bindVertexArray(vertices);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.colorMask(true, true, true, false);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, level.puffs * 6, count);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    gl.bindVertexArray(null);
  };
  // After the sky, which the town draws last, and before the post-process resolves the scene.
  const observer = scene.onAfterDrawPhaseObservable.add(
    () => {
      if (!due) return;
      due = false;
      raw(draw);
      scene.resetCachedMaterial();
    },
    -1,
    true,
  );

  return {
    // In summer, or switched off, nothing is even linked.
    ready: () => shown() && program.ready(),
    get plumes() {
      return shown() ? count : 0;
    },
    setTile(id, mouths) {
      if (mouths?.length) tiles.set(id, smokingChimneys(mouths));
      else if (!tiles.delete(id)) return;
      stale = true;
    },
    prepare({ eye }) {
      const now = performance.now();
      const step = (Math.min(now - last, 200) / 1000) * PLUMES_PER_S;
      last = now;
      most += Math.min(Math.max(wanted - most, -step), step);
      gather(eye[0]!, eye[2]!);
      const evening = Math.min(frame.values[FRAME.sun + 3]! / EVENING_AT, 1);
      count = most > 0 ? pickPlumes(near, eye, { most, reach: level.reach, evening }, plumes) : 0;
      due = count > 0;
      if (!due) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, plumes, 0, count * PLUME_FLOATS);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    dispose() {
      scene.onAfterDrawPhaseObservable.remove(observer);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vertices);
      program.dispose();
    },
  };
}
