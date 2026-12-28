// The player's shadow moves independently of the town's static sun map. Rasterize the actual
// shell and wheels in car coordinates. Translation is free, even at speed. Only a turn, a
// different car or a change of sun angle needs another small single-channel draw.
import { createCityProgram, type CityContext } from '../city/city-layer';
import { FRAME } from '../light/frame-block';
import { ROOF_GLSL, ROOF_PIECES } from '../../traffic/car-roof';
import { CAR_ATTRIBUTE, PLACE_STEPS, ROOF_SHIFT } from './car-format';
import type { CarStock, StockLevel } from './car-stock';

const PIXELS = 256;
export const SHADOW_HALF_M = 6.4;
export const LONGEST_SHADOW = 2.2;
/** Reproject when a roof 1.5 m up would move about half a texel. */
const STEP = SHADOW_HALF_M / PIXELS / 1.5;
const SHADOW_VERTEX = `#version 300 es
precision highp float;
layout(location = ${CAR_ATTRIBUTE.place}) in vec4 aPlace;
uniform vec2 uSlope;
uniform float uRoof;
${ROOF_GLSL}
void main(){
  vec3 p = aPlace.xyz / ${PLACE_STEPS}.0;
  vec3 n = vec3(0.0);
  int piece = (int(aPlace.w) >> ${ROOF_SHIFT}) & ${ROOF_PIECES - 1};
  if (uRoof > 0.0 && piece > 0) foldRoof(piece, uRoof, p, n);
  gl_Position = vec4((p.xz + uSlope * p.y) / ${SHADOW_HALF_M}, 0.0, 1.0);
}`;
const SHADOW_FRAGMENT = `#version 300 es
precision highp float;
out vec4 colour;
void main(){ colour=vec4(1.0); }`;

export interface CarShadow {
  readonly texture: WebGLTexture;
  /** True while the cached shape fits the requested model and direction. `roof`: how far it is open. */
  request(level: StockLevel, axes: ArrayLike<number>, roof?: number): boolean;
  update(): boolean;
  dispose(): void;
}

export function createCarShadow(context: CityContext, stock: CarStock): CarShadow {
  const { gl, frame } = context;
  const program = createCityProgram(context, {
    name: 'car footprint',
    vertex: SHADOW_VERTEX,
    fragment: SHADOW_FRAGMENT,
  });
  const texture = gl.createTexture();
  const target = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, PIXELS, PIXELS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  const forget = context.memory.add('maps', 'тінь машини', () => PIXELS ** 2);
  const clear = new Float32Array(4);
  const sun = frame.values;
  const along = (axes: ArrayLike<number>, i: number) =>
    axes[i]! * sun[FRAME.sun]! +
    axes[i + 1]! * sun[FRAME.sun + 1]! +
    axes[i + 2]! * sun[FRAME.sun + 2]!;
  let wanted: StockLevel | null = null;
  let cached: StockLevel | null = null;
  let x = 0,
    z = 0,
    lastX = 0,
    lastZ = 0,
    fold = 0,
    lastFold = 0;
  return {
    texture,
    request(level, axes, roof = 0) {
      if (sun[FRAME.sun + 3]! > 0.97) return false;
      const dx = -along(axes, 0),
        dz = -along(axes, 8);
      const down = Math.max(along(axes, 4), Math.hypot(dx, dz) / LONGEST_SHADOW, 0.001);
      x = dx / down;
      z = dz / down;
      const drift = Math.max(Math.abs(x - lastX), Math.abs(z - lastZ));
      fold = roof;
      wanted = cached !== level || drift > STEP || fold !== lastFold ? level : null;
      // Use the cheap outline on a model swap or when travelling to another place.
      return cached === level && drift < 0.18;
    },
    update() {
      if (!wanted || !program.ready()) return false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, PIXELS, PIXELS);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.colorMask(true, true, true, true);
      gl.clearBufferfv(gl.COLOR, 0, clear);
      gl.useProgram(program.program);
      gl.uniform2f(program.uniform('uSlope'), x, z);
      gl.uniform1f(program.uniform('uRoof'), fold);
      gl.bindVertexArray(stock.vertices);
      gl.drawElements(gl.TRIANGLES, wanted.count, gl.UNSIGNED_INT, wanted.offset);
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.enable(gl.DEPTH_TEST);
      cached = wanted;
      lastX = x;
      lastZ = z;
      lastFold = fold;
      wanted = null;
      return true;
    },
    dispose() {
      forget();
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(target);
      gl.deleteProgram(program.program);
    },
  };
}
