// Coaches use upright blades on parallel links. Vans use two pivoting blades.
// These are part of the unlit sign mesh. Only wet, nearby, running vehicles
// upload any positions, and the links park again when the shower passes.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { BusShape } from '../bus/seats';
import { BusDetails } from './bus-details';
import { NOSE_SILL_M, RAKE, VAN_SILL_M, COWL_M, vanRake } from './bus-windows';
import { BUS_BLADE, VAN_BLADE } from './wiper-motion';

// The post process samples the last pose actually drawn, including the 40 Hz cap.
const phases = new WeakMap<Mesh, number>();
export const busWiperPhase = (bus: Mesh) => phases.get(bus) ?? 0;
const { armM: ARM_M, xM: PIVOT_X_M, parkRad: PARK_RAD, cycleS: CYCLE_S } = BUS_BLADE;
const RANGE_M = 38;
const STEP_S = 1 / 40;

export function wipers(data: VertexData, shape: BusShape, u: number, v: number) {
  const pos = data.positions as number[];
  const idx = data.indices as number[],
    norm = data.normals as number[],
    uv = data.uvs as number[];
  const bars = new BusDetails();
  const metal = [0.107, 0.12, 0.134] as const;
  const rubber = [0.023, 0.028, 0.043] as const;
  for (const x of [-0.027, 0.027]) bars.tube(metal, 0.011, [x, 0, -0.025], [x, ARM_M, -0.025]);
  const blade = new BusDetails();
  blade.tube(rubber, 0.015, [0, -BUS_BLADE.lowerM, 0.014], [0, BUS_BLADE.upperM, 0.014]);
  blade.tube(metal, 0.012, [0, -0.222, -0.004], [0, 0.312, -0.004]);
  blade.boxes.push([metal, 0.094, 0.049, 0.044, 0, 0, -0.012]);
  const arm = bars.data(),
    edge = blade.data();
  const count = pos.length / 3;
  for (let i = 0; i < 2; i++)
    for (const part of [arm, edge]) {
      const first = pos.length / 3;
      const ix = part.indices!;
      for (let k = 0; k < ix.length; k += 3)
        idx.push(first + ix[k]!, first + ix[k + (i ? 1 : 2)]!, first + ix[k + (i ? 2 : 1)]!);
      for (let k = 0; k < part.positions!.length; k += 3) {
        pos.push(0, 0, 0);
        norm.push(0, 0, -1);
        uv.push(u, v);
      }
    }
  const scale = shape.van ? VAN_BLADE.reachM / (ARM_M + BUS_BLADE.upperM) : 1;
  const slope = shape.van ? vanRake(shape.length) : RAKE;
  const p0 = -shape.length / 2 - 0.022 + (shape.van ? COWL_M : 0);
  const y0 = shape.van ? VAN_SILL_M : shape.floor + NOSE_SILL_M;
  const parts = [arm, edge] as const;
  function pose(a: number) {
    const angle = shape.van ? VAN_BLADE.parkRad + (VAN_BLADE.sweepRad * (1 + a / PARK_RAD)) / 2 : a;
    const s = Math.sin(angle),
      c = Math.cos(angle);
    const out = data.positions!;
    let i = count * 3;
    for (let side = -1; side <= 1; side += 2) {
      const x0 = side * PIVOT_X_M;
      for (const body of parts) {
        const link = body === arm;
        const local = body.positions!;
        for (let k = 0; k < local.length; k += 3) {
          const x = local[k]!,
            y = local[k + 1]!;
          if (shape.van) {
            const along = scale * (link ? y : ARM_M + y);
            const rise = VAN_BLADE.pivotM + s * along + c * x * scale;
            out[i++] = (side < 0 ? -VAN_BLADE.spacingM : 0) + c * along - s * x * scale;
            out[i++] = y0 + rise;
            out[i++] = p0 + local[k + 2]! + rise * slope;
            continue;
          }
          const rise = BUS_BLADE.yM + (link ? c * y - s * x : c * ARM_M + y);
          out[i++] = x0 + side * (link ? c * x + s * y : s * ARM_M + x);
          out[i++] = y0 + rise;
          out[i++] = p0 + local[k + 2]! + Math.max(0, rise) * slope;
        }
      }
    }
  }
  let phase = 0,
    elapsed = 0;
  return {
    park() {
      let offset = count * 4;
      for (let i = 0; i < 2; i++)
        for (const p of [arm, edge]) {
          (data.colors as Float32Array).set(p.colors!, offset);
          offset += p.colors!.length;
        }
      data.positions = new Float32Array(pos);
      pose(-PARK_RAD);
    },
    update(mesh: Mesh, bus: Mesh, wet: boolean) {
      if (!wet && !phase) return;
      const eye = mesh.getScene().activeCamera?.globalPosition;
      if (eye && (eye.x - bus.position.x) ** 2 + (eye.z - bus.position.z) ** 2 > RANGE_M ** 2)
        return;
      elapsed += Math.min(0.1, mesh.getEngine().getDeltaTime() / 1000 || 1 / 60);
      if (elapsed < STEP_S) return;
      const next = phase + elapsed / CYCLE_S;
      phase = next >= 1 ? (wet ? next % 1 : 0) : next;
      elapsed = 0;
      phases.set(bus, phase * 2 * Math.PI);
      pose(-PARK_RAD * Math.cos(2 * Math.PI * phase));
      return true;
    },
  };
}
