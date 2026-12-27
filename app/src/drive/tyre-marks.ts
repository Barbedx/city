// A pair of continuous ribbons over the travelled road, with a fixed history per rear tyre.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { effectMaterial, effectMesh } from './effect-mesh';

const MARKS_PER_TYRE = 180;
const MARK_STEP_M = 0.4;
/** A longer gap is a teleport or a new drift: the marks do not connect across it. */
const MARK_GAP_M = 3;
const MARK_LIFT_M = 0.02;
/** Ignore a road under a bridge when no road triangles were found on the deck itself. */
const SUPPORT_TOLERANCE_M = 0.75;
const MARKS_VISIBLE_M = 250;
/** Pull the marks in front of asphalt overlays (offsets down to −6). */
const MARK_DEPTH_OFFSET = -8;
const TREAD_PX = 64;

/** A single tile for the fleet. Four grooves, staggered cuts in the shoulders, soft edges. */
function tread(scene: Scene) {
  const size = TREAD_PX;
  const data = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const across = Math.abs((x + 0.5) / size - 0.5);
      const edge = Math.min(1, (0.5 - across) * 12);
      const groove = Math.min(Math.abs(across - 0.1), Math.abs(across - 0.29));
      const cut = (y + Math.floor(across * 20) + (x < size / 2 ? 0 : 4)) % 8;
      const rubber = groove < 0.018 ? 0.24 : across > 0.3 && cut < 2 ? 0.48 : 1;
      const grain = 0.8 + 0.2 * (((x * 29 + y * 137 + x * y * 17) & 255) / 255);
      data[4 * (y * size + x) + 3] = 255 * rubber * grain * edge;
    }
  }
  return RawTexture.CreateRGBATexture(data, size, size, scene, true);
}

function contact() {
  return { x: NaN, y: 0, z: 0, alpha: 0, next: 0 };
}

export function createMarks(scene: Scene, roadAt: (x: number, z: number) => number | null) {
  const tyres = [contact(), contact()];
  const to = contact();
  const quads = MARKS_PER_TYRE * tyres.length;
  const positions = new Float32Array(quads * 12);
  const colors = new Float32Array(quads * 16);
  const uvs = new Float32Array(quads * 8);
  const indices: number[] = [];
  for (let i = 0; i < quads; i++) {
    const v = i * 4;
    indices.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    uvs.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8);
  }
  const mesh = effectMesh(scene, 'drift/marks', quads * 4, indices);
  mesh.setVerticesData(VertexBuffer.UVKind, uvs);
  const material = effectMaterial(scene, 'drift/marks', new Color3(0.05, 0.05, 0.055));
  material.opacityTexture = tread(scene);
  material.disableDepthWrite = true;
  material.zOffset = MARK_DEPTH_OFFSET;
  material.zOffsetUnits = MARK_DEPTH_OFFSET * 4;
  mesh.material = material;
  let lastX = NaN;
  let lastZ = NaN;

  const writeQuad = (
    quad: number,
    from: ReturnType<typeof contact>,
    halfWidthM: number,
    length: number,
  ): void => {
    const sx = (-(to.z - from.z) / length) * halfWidthM;
    const sz = ((to.x - from.x) / length) * halfWidthM;
    let p = quad * 12;
    let c = quad * 16;
    for (let corner = 0; corner < 4; corner++) {
      const end = corner < 2 ? from : to;
      const side = corner % 2 === 0 ? -1 : 1;
      positions[p++] = end.x + sx * side;
      positions[p++] = end.y;
      positions[p++] = end.z + sz * side;
      colors[c++] = 1;
      colors[c++] = 1;
      colors[c++] = 1;
      colors[c++] = end.alpha;
    }
  };

  return {
    mesh,
    material,
    clear() {
      lastX = lastZ = NaN;
      for (const tyre of tyres) {
        tyre.x = NaN;
        tyre.next = 0;
      }
      colors.fill(0);
      mesh.setEnabled(false);
    },
    lift(): void {
      for (const tyre of tyres) tyre.x = NaN;
    },
    draw(tyre: number, x: number, carY: number, z: number, alpha: number, widthM: number): boolean {
      const last = tyres[tyre]!;
      const moved = Math.hypot(x - last.x, z - last.z);
      if (moved < MARK_STEP_M) return false;
      const roadY = roadAt(x, z) ?? carY;
      to.x = x;
      to.y = (Math.abs(carY - roadY) < SUPPORT_TOLERANCE_M ? roadY : carY) + MARK_LIFT_M;
      to.z = z;
      to.alpha = alpha;
      const connected = moved < MARK_GAP_M;
      if (connected) {
        writeQuad(tyre * MARKS_PER_TYRE + last.next, last, widthM / 2, moved);
        last.next = (last.next + 1) % MARKS_PER_TYRE;
      }
      last.x = x;
      last.y = to.y;
      last.z = z;
      last.alpha = alpha;
      return connected;
    },
    flush(x: number, z: number): void {
      lastX = x;
      lastZ = z;
      mesh.updateVerticesData(VertexBuffer.PositionKind, positions);
      mesh.updateVerticesData(VertexBuffer.ColorKind, colors);
    },
    show(x: number, z: number): void {
      const near = (x - lastX) ** 2 + (z - lastZ) ** 2 < MARKS_VISIBLE_M ** 2;
      if (mesh.isEnabled() !== near) mesh.setEnabled(near);
    },
  };
}
