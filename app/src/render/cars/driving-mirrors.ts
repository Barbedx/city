// The mirrors share a single small target. Only a visible pane can request
// a capture and it competes with the other local maps for one slot per frame.
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { seatFrame } from '../../drive/seat-frame';
import { createCaptureFrame } from '../city/capture-frame';
import { createCityProgram, type CityContext, type CityLayer } from '../city/city-layer';
import { createPageView } from '../city/page-view';
import { FIRST_LAYER_UNIT } from '../city/texture-units';
import type { CarBody } from '../../traffic/car-renderer';
import { fittedMirrors, type Mirror } from './mirror-fit';
import { aimMirror, mirrorPosition, mirrorVisible } from './mirror-view';
import { MIRROR_VERTEX, MIRROR_FRAGMENT } from './shaders/driving-mirror';

interface Occupied {
  mesh: Mesh;
  model?: string;
}
const WIDTH = 288;
const HEIGHT = 240;
const COLOUR_AND_DEPTH_BYTES = 6;
const MAX_AGE_MS = 400;
const JUMP_M = 8;
const HIGH_HZ = 20;
const MEDIUM_HZ = 12;

function picture(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture();
  const depth = gl.createRenderbuffer();
  const target = gl.createFramebuffer();
  function dispose() {
    gl.deleteTexture(texture);
    gl.deleteRenderbuffer(depth);
    gl.deleteFramebuffer(target);
  }
  gl.activeTexture(gl.TEXTURE0 + FIRST_LAYER_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, WIDTH, HEIGHT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, WIDTH, HEIGHT);
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const ok =
    texture &&
    depth &&
    target &&
    gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!ok) {
    dispose();
    return null;
  }
  return { texture, target, dispose };
}

interface Pane {
  lens: Mirror;
  time: number;
}

export function createDrivingMirrors(
  context: CityContext,
  current: () => Occupied | null,
  bodyFor: (mesh: Mesh) => CarBody | undefined,
  high: boolean,
): CityLayer {
  const { gl } = context;
  const program = createCityProgram(context, {
    name: 'driving-mirrors',
    vertex: MIRROR_VERTEX,
    fragment: MIRROR_FRAGMENT,
    units: { uRear: FIRST_LAYER_UNIT },
  });
  const view = createPageView();
  const capture = createCaptureFrame(context.frame);
  const clear = new Float32Array(4),
    far = new Float32Array([1]);
  const at = new Float64Array(3);
  const axis = new Float32Array(3);
  const world = new Matrix();
  let driver: Mesh | null = null;
  let body: CarBody | undefined;
  let panes: Pane[] = [];
  let map: ReturnType<typeof picture> = null;
  let step = 0;
  const last = new Float64Array(3);
  const intervalMs = 1000 / (high ? HIGH_HZ : MEDIUM_HZ);
  const forget = context.memory.add('maps', 'дзеркала', () =>
    map ? WIDTH * HEIGHT * COLOUR_AND_DEPTH_BYTES : 0,
  );
  context.features.add({
    name: 'дзеркала',
    priority: 18,
    steps: 2,
    savesMs: 0.36,
    apply(n) {
      step = n;
    },
  });
  function active() {
    const car = step === 2 ? null : current();
    const mesh = car?.mesh ?? null;
    if (mesh !== driver) {
      driver = mesh;
      body = mesh ? bodyFor(mesh) : undefined;
      const model = body?.model ?? car?.model;
      panes = model ? fittedMirrors(model).map(lens => ({ lens, time: -Infinity })) : [];
    }
    if (!mesh || !panes.length) return null;
    const matrix = mesh.computeWorldMatrix();
    const m = (body ? seatFrame(matrix, body.lean, world) : matrix).m;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(m[12 + k]! - last[k]!) > JUMP_M) for (const pane of panes) pane.time = -Infinity;
      last[k] = m[12 + k]!;
    }
    return m;
  }
  return {
    ready: program.ready,
    updateMap(main, draw) {
      const m = active();
      if (!m || !program.ready()) return false;
      const now = performance.now();
      let next: Pane | undefined;
      for (const pane of panes) {
        const { lens, time } = pane;
        if (now - time < intervalMs * (step + 1) || (next && time >= next.time)) continue;
        mirrorPosition(at, m, lens);
        if (mirrorVisible(main, at, lens)) next = pane;
      }
      if (!next) return false;
      if (!map) map = picture(gl);
      if (!map) {
        step = 2;
        return true;
      }
      const { lens } = next;
      aimMirror(view, m, lens);
      gl.bindFramebuffer(gl.FRAMEBUFFER, map.target);
      gl.viewport(lens.left, lens.bottom, lens.width, lens.height);
      gl.scissor(lens.left, lens.bottom, lens.width, lens.height);
      gl.enable(gl.SCISSOR_TEST);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
      gl.clearBufferfv(gl.COLOR, 0, clear);
      gl.clearBufferfv(gl.DEPTH, 0, far);
      gl.disable(gl.SCISSOR_TEST);
      try {
        capture(view, draw);
        next.time = now;
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      return true;
    },
    draw(main) {
      const m = active();
      if (!map || !m) return;
      const now = performance.now();
      let bound = false;
      for (const { lens, time } of panes) {
        if (now - time > MAX_AGE_MS) continue;
        mirrorPosition(at, m, lens);
        if (!mirrorVisible(main, at, lens)) continue;
        if (!bound) {
          gl.useProgram(program.program);
          gl.activeTexture(gl.TEXTURE0 + FIRST_LAYER_UNIT);
          gl.bindTexture(gl.TEXTURE_2D, map.texture);
          gl.bindVertexArray(null);
          bound = true;
        }
        for (let k = 0; k < 3; k++) axis[k] = at[k]! - main.eye[k]!;
        gl.uniform3fv(program.uniform('uAnchor'), axis);
        for (let k = 0; k < 3; k++) axis[k] = (m[k]! + m[8 + k]! * lens.rake) * lens.halfWidth;
        gl.uniform3fv(program.uniform('uAcross'), axis);
        for (let k = 0; k < 3; k++)
          axis[k] = (m[4 + k]! + m[8 + k]! * lens.slope) * lens.halfHeight;
        gl.uniform3fv(program.uniform('uRise'), axis);
        gl.uniform3f(
          program.uniform('uLens'),
          lens.square,
          lens.halfWidth / lens.halfHeight,
          Number(!lens.side),
        );
        gl.uniform4f(
          program.uniform('uRect'),
          (lens.left + 0.5) / WIDTH,
          (lens.bottom + 0.5) / HEIGHT,
          (lens.width - 1) / WIDTH,
          (lens.height - 1) / HEIGHT,
        );
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    dispose() {
      forget();
      map?.dispose();
      gl.deleteProgram(program.program);
    },
  };
}
