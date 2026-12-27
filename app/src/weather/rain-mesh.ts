// Rain as one mesh of streaks in a box that travels with the eye; the vertex shader makes them
// fall. Only the motion of the eye has to be measured each frame.
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';

/** Reject camera changes and warps. A vehicle reaches about 55 m/s. */
const MAX_EYE_SPEED_MPS = 70;
const MAX_FRAME_S = 0.12;
const SHUTTER_S = 1 / 36;

const VERTEX = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 eye;
uniform float time;
uniform vec3 velocity;
varying float vAlpha;
varying vec2 vAt;
const vec3 BOX = vec3(30.0, 17.0, 30.0);
void main() {
  float size = fract(position.x * 17.0 + position.z * 41.0);
  // Drop terminal speed, with a crosswind. The motion repeats at the clock wrap.
  vec3 fall = vec3(1.47, -6.5 - size * 4.0, -0.75);
  fall = floor(fall * 1000.0 / BOX + 0.5) * (BOX / 1000.0);
  vec3 away = mod(position * BOX + fall * time - eye + BOX * 0.5, BOX) - BOX * 0.5;
  float d = length(away);
  vec3 trail = (velocity - fall) * ${SHUTTER_S.toFixed(5)};
  vec3 side = normalize(cross(trail, away) + vec3(1e-4, 0.0, 0.0));
  float width = mix(0.005,0.011,size) + 0.00052 * d;
  vec3 p = eye + away + side * uv.x * width + trail * uv.y;
  vAt = uv;
  vAlpha = smoothstep(0.85, 2.8, d) * (1.0 - smoothstep(8.0, 15.0, d)) * (0.32 + 0.42 * size);
  gl_Position = viewProjection * vec4(p, 1.0);
}`;
const FRAGMENT = `precision mediump float;
uniform float light;
varying float vAlpha;
varying vec2 vAt;
void main() {
  // A soft edge and a short bright head fading down the length of the trail.
  float streak = (1.0 - vAt.x * vAt.x) * (1.0 - vAt.y) * smoothstep(0.0,0.16,vAt.y);
  gl_FragColor = vec4(vec3(0.78, 0.82, 0.87) * max(light,0.35), vAlpha * streak);
}`;

export interface RainMesh {
  /** `light`: 0..1, how bright the drops are. */
  update(shown: boolean, time: number, light: number): void;
  dispose(): void;
}

export function createRainMesh(scene: Scene, drops: number): RainMesh {
  return createFallMesh(scene, drops, 'weather/rain', VERTEX, FRAGMENT, true);
}

/** Quads with a random place each, moved by their own vertex shader round the eye. */
export function createFallMesh(
  scene: Scene,
  drops: number,
  name: string,
  vertexSource: string,
  fragmentSource: string,
  streaks = false,
): RainMesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < drops; i++) {
    const seed = [Math.random(), Math.random(), Math.random()];
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ] as const) {
      positions.push(...seed);
      uvs.push(u, v);
    }
    const a = i * 4;
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  const mesh = new Mesh(name, scene);
  Object.assign(new VertexData(), { positions, uvs, indices }).applyToMesh(mesh);
  const material = new ShaderMaterial(
    name,
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'uv'],
      uniforms: ['viewProjection', 'eye', 'time', 'light', ...(streaks ? ['velocity'] : [])],
      needAlphaBlending: true,
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.alphaMode = Constants.ALPHA_COMBINE;
  const eye = new Vector3();
  const velocity = new Vector3();
  let elapsed = 0,
    previous = -Infinity;
  material.onBindObservable.add(() => {
    const at = scene.activeCamera?.globalPosition ?? Vector3.ZeroReadOnly;
    const effect = material.getEffect();
    if (streaks) {
      const dt = elapsed - previous;
      if (dt > 0 && dt < MAX_FRAME_S) {
        at.subtractToRef(eye, velocity);
        velocity.scaleInPlace(1 / dt);
        if (velocity.lengthSquared() > MAX_EYE_SPEED_MPS ** 2) velocity.setAll(0);
      } else if (dt !== 0) velocity.setAll(0);
      previous = elapsed;
      effect?.setVector3('velocity', velocity);
    }
    eye.copyFrom(at);
    effect?.setVector3('eye', eye);
  });
  mesh.material = material;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  return {
    update(shown, time, light) {
      mesh.setEnabled(shown);
      if (!shown) {
        previous = -Infinity;
        return;
      }
      elapsed = time;
      material.setFloat('time', time % 1000);
      material.setFloat('light', light);
    },
    dispose() {
      mesh.dispose();
      material.dispose();
    },
  };
}
