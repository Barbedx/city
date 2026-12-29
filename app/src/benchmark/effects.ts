import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Session } from '../app/session';
import { createCrashEffects } from '../destruction/crash-effects';
import { createMarks } from '../drive/tyre-marks';
import { createPuffs, type PuffLook } from '../drive/puffs';
import { BusDetails } from '../render/bus-details';
import { detailedMesh } from '../render/bus-parts';
import type { Ground } from './course';
import { GATE_M, IMPACT_S, drift, route, smooth } from './stunts';

const SMOKE: PuffLook = {
  color: [0.72, 0.73, 0.74],
  lifeS: 1.45,
  fromM: 0.21,
  toM: 1.44,
  alpha: 0.52,
  riseMps: 0.53,
};
// Breakaway striped roadworks barricade. Its inner end is just outside the sedan's mirror.
export function stuntEffects(s: Session, ground: Ground) {
  const { scene } = s;
  const kit = new BusDetails();
  const orange = [1, 0.15, 0.01] as const,
    white = [0.97, 0.98, 0.95] as const;
  for (const x of [-0.7, 0.7]) {
    kit.boxes.push(
      [[0.11, 0.1, 0.1], 0.37, 0.14, 0.83, x, 0.07, 0],
      [orange, 0.11, 1.16, 0.1, x, 0.64, 0],
    );
    kit.boxes.push([[1, 0.68, 0.05], 0.22, 0.17, 0.16, x, 1.28, 0]);
  }
  for (const y of [0.5, 1])
    for (let i = 0; i < 8; i++)
      kit.boxes.push([i % 2 ? white : orange, 0.25, 0.28, 0.14, 0.25 * i - 0.875, y, 0.11]);
  const gate = detailedMesh(scene, 'chase/barricade', kit.data());
  const point = route(GATE_M, 3.64);
  const crash = createCrashEffects(scene, {
    quality: s.quality.get(),
    audio: s.audio,
    light: 0.91,
    jolt() {},
  });
  const marks = createMarks(scene, ground),
    smoke = createPuffs(scene, 'chase/tyres', 72);
  let hit = false;
  function slide(mesh: Mesh, amount: number) {
    const { x, y, z } = mesh.position,
      c = Math.cos(mesh.rotation.y),
      s = Math.sin(mesh.rotation.y);
    let draw = false;
    for (const i of [0, 1]) {
      const side = i ? 0.79 : -0.79;
      const px = x + 1.32 * s + side * c,
        pz = z + 1.32 * c - side * s;
      if (!marks.draw(i, px, y, pz, amount * 0.9, 0.24)) continue;
      draw = true;
      smoke.emit(SMOKE, px, y + 0.15, pz, side, 0.32, amount);
    }
    if (draw) marks.flush(x, z);
  }
  return {
    update(t: number, dt: number, hero: Mesh, patrol: Mesh) {
      const elapsed = Math.max(0, t - IMPACT_S),
        throwS = Math.min(1.22, elapsed);
      const at = route(GATE_M + throwS * 10.5, 3.64 + throwS * 1.08);
      gate.position.set(
        at.x,
        ground(at.x, at.z) + throwS * (1.22 - throwS) * 6.8 + 0.16 * smooth(elapsed, 1, 1.22),
        at.z,
      );
      gate.rotation.set(-throwS * 6.44, point.yaw + throwS * 4, throwS * 2.6);
      if (!hit && t >= IMPACT_S) {
        hit = true;
        s.fleet!.setDamage(patrol, 0.92, 0.8, -2);
        const { x, z } = route(GATE_M, 2.87),
          base = ground(x, z);
        crash.hit({
          material: 'car',
          x,
          y: base + 0.78,
          z,
          vx: 2,
          vz: -18,
          closing: 25,
          ground: base,
        });
      }
      const slip = Math.min(1, Math.abs(drift(t)) * 2.5);
      if (slip > 0.1) slide(hero, slip);
      else if (hit && elapsed < 1.6) slide(patrol, 0.61);
      else marks.lift();
      marks.show(hero.position.x, hero.position.z);
      if (hit && elapsed < 2.8 && Math.floor(elapsed * 12) !== Math.floor((elapsed - dt) * 12)) {
        const { x, y, z } = patrol.position;
        crash.steam(
          x - 1.5 * Math.sin(patrol.rotation.y),
          y + 0.92,
          z - 1.5 * Math.cos(patrol.rotation.y),
          0.9,
        );
      }
      smoke.update(dt);
      crash.update(dt);
    },
    dispose() {
      gate.dispose();
      crash.dispose();
      marks.material.opacityTexture?.dispose();
      for (const { mesh, material } of [smoke, marks]) {
        mesh.dispose();
        material.dispose();
      }
    },
  };
}
