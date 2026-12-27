// A moving reflection of the static street. Capture a single direction between frames,
// keeping the previous complete cube visible until its replacement has all five faces.
// The floor is shaded analytically by the car shader, and empty pixels show the live sky.
import { FRAME, writeVec4, type FrameBlock } from '../light/frame-block';
import type { FeatureList } from '../pace/features';
import { textureBytes, type MemoryLedger } from './memory-ledger';
import { createPageView, sidePlanes, type PageView } from './page-view';

export const STREET_PIXELS = 192;
export const STREET_REACH_M = 120;
const NEAR_M = 0.55;
const STEP_M = 2.4;
const TELEPORT_M = 15;
const BLEND_MS = 105;
/** Ignore tiny increments while light and surface wetness interpolate. */
const LIGHT_STEP = 0.045;
const WET_STEP = 0.2;
// WebGL cube face order and axes for texture coordinates increasing to the right and up.
// +X, -X, +Z, -Z, +Y. The sixth face is left clear.
const FACES = [
  [0, [1, 0, 0], [0, 0, -1], [0, -1, 0]],
  [1, [-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  [4, [0, 0, 1], [1, 0, 0], [0, -1, 0]],
  [5, [0, 0, -1], [-1, 0, 0], [0, -1, 0]],
  [2, [0, 1, 0], [1, 0, 0], [0, 0, 1]],
] as const;

/** A 90° view in the town's eye-relative coordinates. Returns the GL cube face index. */
export function streetView(view: PageView, index: number): number {
  const [face, forward, right, up] = FACES[index]!;
  const m = view.viewProjection;
  const span = STREET_REACH_M - NEAR_M;
  for (let i = 0; i < 3; i++) {
    m[i * 4] = right[i]!;
    m[i * 4 + 1] = up[i]!;
    m[i * 4 + 2] = (forward[i]! * (STREET_REACH_M + NEAR_M)) / span;
    m[i * 4 + 3] = forward[i]!;
  }
  m[14] = (-2 * NEAR_M * STREET_REACH_M) / span;
  view.forward.set(forward);
  view.right.set(right);
  view.up.set(up);
  view.smallReach = 42;
  view.reachPerMetre = STREET_PIXELS / 6;
  view.depthPerPixel = (4 * NEAR_M * STREET_REACH_M) / span / STREET_PIXELS;
  sidePlanes(m, view.eye, view.planes);
  return face;
}

interface Picture {
  readonly texture: WebGLTexture;
  readonly eye: Float64Array;
  ready: boolean;
}

export interface StreetReflection {
  readonly current: Picture;
  readonly previous: Picture;
  readonly blend: number;
  /** Stop refreshing when there is no visible car close by. */
  focus(x: number, y: number, z: number): void;
  /** Nearby scenery changed outside the page store, e.g. a tree fell. */
  changed(): void;
  update(revision: number, draw: (view: PageView) => void): boolean;
  dispose(): void;
}

export function createStreetReflection(
  gl: WebGL2RenderingContext,
  frame: FrameBlock,
  memory: MemoryLedger,
  features: FeatureList,
): StreetReflection {
  const cube = gl.TEXTURE_CUBE_MAP;
  const picture = (): Picture => {
    const texture = gl.createTexture();
    gl.bindTexture(cube, texture);
    gl.texStorage2D(
      cube,
      1 + Math.floor(Math.log2(STREET_PIXELS)),
      gl.RGBA8,
      STREET_PIXELS,
      STREET_PIXELS,
    );
    gl.texParameteri(cube, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(cube, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(cube, null);
    return { texture, eye: new Float64Array(3), ready: false };
  };
  let current = picture(),
    previous = picture();
  const target = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, STREET_PIXELS, STREET_PIXELS);
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const forget = memory.add(
    'maps',
    'відбиття вулиці',
    () => textureBytes(STREET_PIXELS, { layers: 12 }) + 2 * STREET_PIXELS ** 2,
  );
  let enabled = true;
  features.add({
    name: 'відбиття вулиці',
    priority: 21,
    steps: 1,
    savesMs: 0.55,
    apply(step) {
      enabled = step === 0;
    },
  });
  const view = createPageView();
  const wanted = new Float64Array(3).fill(NaN);
  const { values } = frame;
  const saved = new Float32Array(values.length);
  const clear = new Float32Array(4);
  const far = new Float32Array([1]);
  let face = 0,
    stamp = -1,
    finished = -Infinity,
    blend = 0;
  let night = -1,
    wet = -1,
    overcast = -1;
  const moved = (eye: Float64Array) =>
    Math.hypot(wanted[0]! - eye[0]!, wanted[1]! - eye[1]!, wanted[2]! - eye[2]!);

  function aim() {
    saved.set(values);
    values.set(view.viewProjection, FRAME.viewProjection);
    writeVec4(values, FRAME.eye, view.eye, values[FRAME.eye + 3]!);
    writeVec4(values, FRAME.right, view.right, view.depthPerPixel);
    writeVec4(values, FRAME.up, view.up, values[FRAME.up + 3]!);
    // sunProjection takes positions relative to the main camera.
    for (let i = 0; i < 4; i++) {
      const row = FRAME.sunProjection + i;
      for (let axis = 0; axis < 3; axis++)
        values[row + 12]! += saved[row + 4 * axis]! * (view.eye[axis]! - saved[FRAME.eye + axis]!);
    }
    frame.upload();
  }

  return {
    get current() {
      return current;
    },
    get previous() {
      return previous;
    },
    get blend() {
      return blend;
    },
    focus(x, y, z) {
      wanted[0] = x;
      wanted[1] = y;
      wanted[2] = z;
    },
    changed() {
      stamp = -1;
    },
    update(revision, draw) {
      if (!enabled || !Number.isFinite(wanted[0])) {
        current.ready = previous.ready = false;
        face = 0;
        return false;
      }
      const now = performance.now();
      const elapsed = now - finished;
      const light = values[FRAME.sun + 3]!;
      if (moved(view.eye) > TELEPORT_M || Math.abs(night - light) > 0.14) {
        current.ready = previous.ready = false;
        face = 0;
      }
      blend = previous.ready ? Math.min(elapsed / BLEND_MS, 1) : 1;
      if (face === 0) {
        const water = values[FRAME.halo + 3]!;
        const cloud = values[FRAME.bounce + 3]!;
        if (current.ready) {
          if (blend < 1) return false;
          if (
            revision === stamp &&
            Math.abs(light - night) < LIGHT_STEP &&
            Math.abs(wet - water) < WET_STEP &&
            Math.abs(cloud - overcast) < LIGHT_STEP &&
            moved(current.eye) < STEP_M
          )
            return false;
        }
        wet = water;
        overcast = cloud;
        view.eye.set(wanted);
        previous.ready = false;
        stamp = revision;
        night = light;
      }
      const side = streetView(view, face);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + side,
        previous.texture,
        0,
      );
      gl.viewport(0, 0, STREET_PIXELS, STREET_PIXELS);
      gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
      gl.clearBufferfv(gl.COLOR, 0, clear);
      gl.clearBufferfv(gl.DEPTH, 0, far);
      aim();
      try {
        draw(view);
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        values.set(saved);
        frame.upload();
      }
      if (++face === FACES.length) {
        gl.bindTexture(cube, previous.texture);
        gl.generateMipmap(cube);
        gl.bindTexture(cube, null);
        previous.eye.set(view.eye);
        previous.ready = true;
        const old = current;
        current = previous;
        previous = old;
        finished = now;
        blend = previous.ready ? 0 : 1;
        face = 0;
      }
      return true;
    },
    dispose() {
      forget();
      gl.deleteTexture(previous.texture);
      gl.deleteTexture(current.texture);
      gl.deleteRenderbuffer(depth);
      gl.deleteFramebuffer(target);
    },
  };
}

// A projection may be dirty on every frame of a turn. Give each map first
// refusal in turn, and yield unused slots without rendering twice in a frame.
export function localMapUpdates(layer: () => boolean, street: () => boolean) {
  let streetFirst = false;
  return () => {
    if (streetFirst && street()) {
      streetFirst = false;
      return 'street reflection';
    }
    if (layer()) {
      streetFirst = true;
      return 'layer map';
    }
    return !streetFirst && street() ? 'street reflection' : null;
  };
}
