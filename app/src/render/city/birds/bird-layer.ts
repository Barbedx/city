// Draws all birds with one instanced call. The shader moves wings, legs and head from the few
// numbers of a bird; nothing is skinned on the processor.
import type { Bird } from '../../../nature/birds/bird';
import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { createLateProgram, type CityContext, type CityLayer } from '../city-layer';
import { COATS } from './bird-coats';
import { birdVertices, JOINTS, KINDS, PART, ROLES, VERTEX_FLOATS } from './bird-shapes';

/** Floats of a bird: place, yaw / pitch, wings, beat, peck / stride, kind, coat, height / size, bank. */
const BIRD_FLOATS = 14;
/** Birds grow out of nothing over the last metres of sight. */
const FADE_M = 12;
const COATS_EACH = 4;
/** Pigeons are a little larger than life: the camera stands behind the player. */
const SCALE = { pigeon: 1.25, hen: 1.08, cock: 1.08 } as const;

const glsl = (values: readonly number[]): string =>
  `vec3(${values.map(v => v.toFixed(4)).join(', ')})`;
const palette = KINDS.flatMap(kind => COATS[kind].flat()).map(glsl);
const joints = KINDS.map(kind => JOINTS[kind]);

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aKind;  // part, role, kind
layout(location = 3) in vec4 aBird;  // from the eye, yaw
layout(location = 4) in vec4 aMove;  // pitch, wings, beat, peck
layout(location = 5) in vec4 aBody;  // stride, kind, coat, height over the ground
layout(location = 6) in vec2 aSize;  // size, bank
${FRAME_GLSL}
${SKY_GLSL}
out vec3 vPlace;
out vec3 vNormal;
out vec3 vAmbient;
out vec4 vColour; // a: 1 bird, 0 shade
out vec3 vShade;  // place in the shade, strength
const vec3 COLOURS[${palette.length}] = vec3[](${palette.join(', ')});
const vec2 NECK[3] = vec2[](${joints.map(j => `vec2(${j.neck.join(', ')})`).join(', ')});
const vec2 HIP[3] = vec2[](${joints.map(j => `vec2(${j.hip.join(', ')})`).join(', ')});
const vec3 SHOULDER[3] = vec3[](${joints.map(j => `vec3(${j.shoulder.join(', ')})`).join(', ')});
/** Turns y, z about the x axis: positive lowers the beak. */
void nod(inout vec3 p, inout vec3 n, vec2 joint, float angle) {
  float c = cos(angle), s = sin(angle);
  vec2 q = p.yz - joint;
  p.yz = joint + vec2(c * q.x + s * q.y, c * q.y - s * q.x);
  n.yz = vec2(c * n.y + s * n.z, c * n.z - s * n.y);
}
void main() {
  int part = int(aKind.x + 0.5);
  int kind = int(aKind.z + 0.5);
  float yaw = aBird.w;
  mat2 around = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw));
  vec3 p = aPlace, n = aNormal;
  float wings = aMove.y, peck = aMove.w, step_ = aBody.x;
  vShade = vec3(0.0);
  if (part == ${PART.shadow}) {
    // Sinks to the ground, wider and paler the higher the bird is.
    vShade = vec3(sign(aNormal.x), sign(aNormal.z), 0.5 / (1.0 + aBody.w * aBody.w * 0.6));
    p.xz *= 1.0 + 0.8 * wings;
    p.xz = around * p.xz;
    p.y = 0.012 - aBody.w;
    n = vec3(0.0, 1.0, 0.0);
  } else {
    if (part == ${PART.head}) {
      nod(p, n, NECK[kind], peck * (kind == 0 ? 1.75 : 1.85));
      // The head stays behind and jerks forward, once a step.
      p.z += (fract(step_ / 3.14159) - 0.5) * (kind == 0 ? 0.03 : 0.035) * (1.0 - wings) * (1.0 - peck);
    } else if (part == ${PART.legLeft} || part == ${PART.legRight}) {
      float swing = sin(step_ + (part == ${PART.legLeft} ? 0.0 : 3.14159)) * 0.5;
      nod(p, n, HIP[kind], mix(swing, 1.25, wings));
    } else if (part != ${PART.body}) {
      float side = part == ${PART.wingLeft} ? -1.0 : 1.0;
      vec3 root = SHOULDER[kind];
      float out_ = abs(p.x) - root.x;
      float stretch = smoothstep(0.0, 1.0, wings);
      // The tip follows the arm.
      float angle = 0.12 + sin(aMove.z - out_ * 4.0) * (kind == 0 ? 0.95 : 0.8);
      p.x = side * (root.x * mix(0.6, 1.0, stretch) + out_ * cos(angle) * stretch);
      p.y = root.y - 0.03 * (1.0 - stretch) + out_ * sin(angle) * stretch;
      p.z = root.z + (p.z - root.z) * mix(0.3, 1.0, stretch);
      n = normalize(vec3(-side * sin(angle), cos(angle), 0.0));
    }
    // The body leans to the food and with the flight.
    if (part != ${PART.legLeft} && part != ${PART.legRight} || wings > 0.5)
      nod(p, n, HIP[kind], peck * 0.42 + aMove.x);
    float c = cos(aSize.y), s = sin(aSize.y);
    p.xy = mat2(c, s, -s, c) * p.xy;
    n.xy = mat2(c, s, -s, c) * n.xy;
    p.xz = around * p.xz;
    n.xz = around * n.xz;
  }
  vPlace = aBird.xyz + p * aSize.x;
  if (part == ${PART.shadow}) vPlace.y = aBird.y + p.y;
  vNormal = n;
  vAmbient = ambientLight(n);
  int coat = kind * ${COATS_EACH} + int(aBody.z + 0.5);
  vColour = vec4(COLOURS[coat * ${ROLES} + int(aKind.y + 0.5)], part == ${PART.shadow} ? 0.0 : 1.0);
  // Of the three bodies in the buffer only that of this bird is left.
  gl_Position = kind == int(aBody.y + 0.5) ? uViewProjection * vec4(vPlace, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec3 vPlace;
in vec3 vNormal;
in vec3 vAmbient;
in vec4 vColour;
in vec3 vShade;
out vec4 colour;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${LIGHT_GLSL}
void main() {
  if (vColour.a < 0.5) {
    float rim = max(1.0 - dot(vShade.xy, vShade.xy), 0.0);
    float dark = vShade.z * smoothstep(0.0, 0.7, rim);
    if (dark < 0.02) discard;
    colour = vec4(0.0, 0.0, 0.0, dark);
    return;
  }
  vec3 n = normalize(vNormal);
  if (dot(n, vPlace) > 0.0) n = -n;
  Site site = siteAt(vPlace + uEye.xyz, n);
  vec3 light = litSurface(vColour.rgb, 0.8, vec3(0.04), vPlace, n, vAmbient, site, 0.9);
  colour = vec4(display(throughAir(light, vPlace)), 1.0);
}`;

export interface BirdLayer extends CityLayer {
  /** The birds of the next frames, at most as many as there is room for. */
  show(birds: readonly Bird[]): void;
}

/** Size of a bird at a distance, 0 at the end of sight. */
export function sizeAt(distance: number, reach: number): number {
  const share = Math.min(Math.max((reach - distance) / FADE_M, 0), 1);
  return share * share * (3 - 2 * share);
}

export function createBirdLayer(context: CityContext, most: number, reach: number): BirdLayer {
  const { gl, raw, frame, memory } = context;
  const program = createLateProgram(context, {
    name: 'birds',
    vertex: VERTEX,
    fragment: FRAGMENT,
    defines: ['SUN_MAP'],
  });
  const vertices = birdVertices();
  const corners = vertices.length / VERTEX_FLOATS;
  const rows = new Float32Array(most * BIRD_FLOATS);
  let shown: readonly Bird[] = [];
  let count = 0;
  const { shape, list, array } = raw(() => {
    const shape = gl.createBuffer();
    const list = gl.createBuffer();
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    const attribute = (place: number, size: number, stride: number, at: number, each: number) => {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, stride * 4, at * 4);
      gl.vertexAttribDivisor(place, each);
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, shape);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    for (const [place, at] of [
      [0, 0],
      [1, 3],
      [2, 6],
    ] as const)
      attribute(place, 3, VERTEX_FLOATS, at, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, list);
    gl.bufferData(gl.ARRAY_BUFFER, rows.byteLength, gl.DYNAMIC_DRAW);
    for (const [place, size, at] of [
      [3, 4, 0],
      [4, 4, 4],
      [5, 4, 8],
      [6, 2, 12],
    ] as const)
      attribute(place, size, BIRD_FLOATS, at, 1);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return { shape, list, array };
  });
  memory.add('layers', 'птахи', () => vertices.byteLength + rows.byteLength);

  return {
    ready: () => program.ready(),
    show: birds => void (shown = birds),
    prepare({ eye }) {
      count = 0;
      for (const bird of shown) {
        const x = bird.x - eye[0]!;
        const y = bird.y - eye[1]!;
        const z = bird.z - eye[2]!;
        const size =
          sizeAt(Math.hypot(x, y, z), reach) * (0.92 + 0.12 * bird.nerve) * SCALE[bird.kind];
        if (size <= 0.01 || count === most) continue;
        const pace = Math.hypot(bird.vx, bird.vz);
        // Climbs with the breast up, leans into the bend of its circle.
        const pitch = bird.flying ? -Math.atan2(bird.vy, Math.max(pace, 2)) * 0.6 : 0;
        const bank = bird.flying ? bird.lean : 0;
        const kind = KINDS.indexOf(bird.kind);
        rows.set(
          [
            ...[x, y, z, bird.yaw],
            ...[pitch, bird.wings, bird.beat % (Math.PI * 200), bird.peck],
            ...[bird.stride % (Math.PI * 200), kind, bird.coat, Math.max(0, bird.y - bird.ground)],
            ...[size, bank],
          ],
          count++ * BIRD_FLOATS,
        );
      }
      if (!count) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, list);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, rows, 0, count * BIRD_FLOATS);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    drawLate() {
      if (!count) return;
      frame.bind();
      gl.useProgram(program.program);
      gl.bindVertexArray(array);
      gl.colorMask(true, true, true, false);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, count);
      gl.disable(gl.BLEND);
      gl.colorMask(true, true, true, true);
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteBuffer(shape);
      gl.deleteBuffer(list);
      gl.deleteVertexArray(array);
      program.dispose();
    },
  };
}
