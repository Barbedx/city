import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { ARMS, type Attack, type Position } from '../../army/engagement';
import type { Point } from '../../police/route';
import { createPuffs, type PuffLook } from '../../drive/puffs';
import { SPARK_SHINE } from '../light/page-light-state';
import { BusDetails } from '../bus-details';
import { detailedMesh, type Colour } from '../bus-parts';
import type { Vec } from './paint';

const SHINE: Colour = [1, 0.82, 0.451];
const OUTLINE_M = 0.146;
const DUST: PuffLook = {
  color: [0.54, 0.503, 0.446],
  fromM: 0.14,
  toM: 1.75,
  lifeS: 1.28,
  riseMps: 0.47,
  alpha: 0.56,
};
const FIRE: PuffLook = {
  color: [SPARK_SHINE, 1.174, 0.244],
  fromM: 0.62,
  toM: 1.411,
  lifeS: 0.251,
  riseMps: 0.67,
  alpha: 0.886,
};
const GLARE: PuffLook = {
  color: [SPARK_SHINE, 2.583, 1.773],
  fromM: 0.481,
  toM: 0.956,
  lifeS: 0.138,
  riseMps: 0.61,
  alpha: 1,
};
const PARTICLES = 30;
const TRACE_S = 0.052;

function surface(scene: Scene, name: string, colour: Colour) {
  const material = new StandardMaterial(name, scene);
  material.disableLighting = true;
  material.diffuseColor = Color3.Black();
  material.backFaceCulling = false;
  material.emissiveColor = new Color3(...colour);
  material.specularColor = Color3.Black();
  return material;
}

function ring() {
  const b = new BusDetails();
  const count = 36;
  function at(i: number, r: number): Vec {
    const a = (i * Math.PI * 2) / count;
    return [Math.sin(a) * r, 0, Math.cos(a) * r];
  }
  for (let i = 0; i < count; i++) {
    const r = i % 3 === 0 ? 0.803 : 0.932;
    b.panel(SHINE, at(i, 1), at(i + 0.85, 1), at(i + 0.85, r), at(i, r), [0, 1, 0]);
  }
  return b.data();
}

function direction(mesh: Mesh, x: number, y: number, z: number) {
  mesh.rotation.set(Math.atan2(y, Math.hypot(x, z)), Math.atan2(-x, -z), 0);
}

/** All effects are retained for this call-out. A second shot never creates
 * new geometry, lights, particles or materials. */
export function battleEffects(scene: Scene, ground: (x: number, z: number) => number) {
  const orange = surface(scene, 'army/amber', [1.77, 0.734, 0.118]);
  const hot = surface(scene, 'army/flash', [3.51, 2.38, 0.953]);
  const lamp = surface(scene, 'army/beam', [0.896, 0.943, 1]);
  lamp.alpha = 0.064;
  const cone = new BusDetails();
  cone.turn(
    [0, 0, 0],
    [0, 0, -1],
    26,
    [
      [0.035, 0, 0, SHINE],
      [1, 1, 0, SHINE],
    ],
    true,
  );
  const beam = detailedMesh(scene, 'army/search', cone.data());
  beam.material = lamp;
  const sight = detailedMesh(scene, 'army/warning', ring());
  sight.material = orange;
  const puffs = createPuffs(scene, 'army/burst', PARTICLES);
  puffs.clear();
  const tube = new BusDetails();
  tube.turn(
    [0, 0, 0],
    [0, 0, -1],
    6,
    [
      [1, 0, 0, SHINE],
      [0.18, -1, 0, SHINE],
    ],
    true,
  );
  const data = tube.data();
  const streaks = Array.from({ length: 3 }, () => {
    const r = detailedMesh(scene, 'army/tracer', data);
    r.material = hot;
    return r;
  });
  const meshes = [sight, beam, puffs.mesh, ...streaks];
  for (const m of meshes) m.setEnabled(false);
  function flare(at: Position, heavy: boolean, ground: boolean) {
    const count = heavy ? 9 : 4;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4;
      const speed = ((i % 3) + 2) * (heavy ? 1 : 0.58);
      const dx = Math.cos(a),
        dz = Math.sin(a);
      if (ground)
        puffs.emit(
          DUST,
          at.x + dx * 0.25,
          at.y - OUTLINE_M,
          at.z + dz * 0.25,
          speed * dx,
          speed * dz,
          1,
        );
      const y = ground ? at.y : at.y - 0.626;
      puffs.emit(i % 2 ? FIRE : GLARE, at.x, y, at.z, dx * speed, dz * speed, 0.74);
    }
  }
  const raised = (p: Point) => ({ x: p.x, z: p.z, y: ground(p.x, p.z) + OUTLINE_M });
  function draw(shot: Attack | null) {
    const flying = shot?.phase === 'flight';
    sight.setEnabled(!!shot && !flying);
    const count = flying ? (shot!.unit === 'tank' ? 1 : 3) : 0;
    for (let i = 0; i < streaks.length; i++) streaks[i]!.setEnabled(i < count);
    if (!shot) return;
    const at = raised(shot.target);
    const spec = ARMS[shot.unit];
    if (!flying) {
      const r = spec.radiusM;
      sight.position.set(at.x, at.y, at.z);
      const pitch = Math.atan2(ground(at.x, at.z - r) - ground(at.x, at.z + r), r * 2);
      const roll = Math.atan2(ground(at.x + r, at.z) - ground(at.x - r, at.z), r * 2);
      sight.rotation.set(pitch, 0, roll);
      sight.scaling.setAll(r);
      const locked = shot.phase === 'locked';
      orange.emissiveColor.set(1.28, locked ? 0.11 : 0.672, 0.119);
      orange.alpha = 0.88 + 0.115 * Math.sin(shot.leftS * 12);
      return;
    }
    const origin = shot.origin!;
    for (let i = 0; i < count; i++) {
      const mesh = streaks[i]!;
      const elapsed = spec.flightS - shot.leftS - i * TRACE_S;
      if (elapsed < 0) {
        mesh.setEnabled(false);
        continue;
      }
      const t = Math.min(1, elapsed / (spec.flightS - (count - 1) * TRACE_S));
      const x = at.x - origin.x + i * 0.376,
        y = at.y - origin.y,
        z = at.z - origin.z - i * 0.326;
      mesh.position.set(origin.x + x * t, origin.y + y * t, origin.z + z * t);
      direction(mesh, x, y, z);
      const width = shot.unit === 'tank' ? 0.097 : 0.052;
      mesh.scaling.set(width, width, Math.min(4.29, t * Math.hypot(x, y, z)));
    }
  }
  return {
    fire(shot: Attack) {
      flare(shot.origin!, shot.unit === 'tank', false);
    },
    hit(shot: Attack) {
      flare(raised(shot.target), shot.unit === 'tank', true);
    },
    update(dt: number, shot: Attack | null) {
      draw(shot);
      puffs.update(dt);
    },
    search(origin: Position | null, target: Point) {
      beam.setEnabled(origin !== null);
      if (!origin) return;
      beam.position.set(origin.x, origin.y, origin.z);
      const x = target.x - origin.x,
        z = target.z - origin.z,
        y = ground(target.x, target.z) - origin.y;
      direction(beam, x, y, z);
      beam.scaling.set(3.43, 3.43, Math.hypot(x, y, z));
    },
    dispose() {
      for (const m of meshes) m.dispose();
      for (const material of [hot, orange, lamp, puffs.material]) material.dispose();
    },
  };
}
