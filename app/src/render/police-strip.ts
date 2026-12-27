// A folded rubber strip and its two reflective end markers. Only constructed
// for an active pursuit. The two blue caps share a single flashing material.
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { STRIP_HALF_M, type StripSite } from '../police/spike-site';
import { BusDetails } from './bus-details';
import { detailedMesh, type Colour } from './bus-parts';

const BASE: Colour = [0.067, 0.075, 0.089];
const RUBBER: Colour = [0.115, 0.137, 0.159];
const EDGE: Colour = [0.306, 0.348, 0.395];
const STEEL: Colour = [0.723, 0.754, 0.77];
const ORANGE: Colour = [1, 0.336, 0.039];
const YELLOW: Colour = [1, 0.812, 0.126];
const WHITE: Colour = [0.954, 0.956, 0.97];
const BLUE: Colour = [0.075, 0.418, 1];
const LINKS = 12;
const CLEARANCE_M = 0.016;
const FLASH_S = 0.82;

export function stripGeometry() {
  const bed = new BusDetails(),
    lights = new BusDetails();
  const span = (2 * STRIP_HALF_M) / LINKS;
  for (let i = 0; i < LINKS; i++) {
    const x = -STRIP_HALF_M + span * (i + 0.5);
    bed.boxes.push(
      [BASE, span - 0.003, 0.029, 0.274, x, 0.014, 0],
      [i % 2 ? YELLOW : RUBBER, span - 0.007, 0.043, 0.039, x, 0.032, 0.12],
      [i % 2 ? RUBBER : YELLOW, span - 0.007, 0.043, 0.039, x, 0.032, -0.12],
    );
    for (const s of [-1, 1]) {
      bed.tube(EDGE, 0.016, [x - span / 2, 0.045, s * 0.092], [x + span / 2, 0.045, -s * 0.092], 4);
      bed.turn([x + s * 0.045, 0.048, s * 0.059], [0, 1, 0], 5, [
        [0.023, 0, 0, BASE],
        [0.014, 0.028, 0, STEEL],
        [0.002, 0.097, 0.3, WHITE],
      ]);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * (STRIP_HALF_M + 0.127);
    bed.boxes.push(
      [BASE, 0.276, 0.047, 0.31, x, 0.0235, 0],
      [RUBBER, 0.25, 0.033, 0.28, x, 0.059, 0],
    );
    // Highway marker with a fluted rubber foot and two white retroreflective bands.
    bed.turn(
      [x, 0, 0],
      [0, 1, 0],
      12,
      [
        [0.117, 0.061, 0, RUBBER],
        [0.113, 0.088, 0.1, ORANGE],
        [0.095, 0.19, 0.15, ORANGE],
        [0.094, 0.191, 0.15, WHITE],
        [0.083, 0.26, 0.15, WHITE],
        [0.082, 0.261, 0.15, ORANGE],
        [0.069, 0.346, 0.15, ORANGE],
        [0.068, 0.347, 0.15, WHITE],
        [0.058, 0.412, 0.15, WHITE],
        [0.057, 0.413, 0.15, ORANGE],
        [0.047, 0.489, 0.2, ORANGE],
        [0.049, 0.5, 0, BASE],
        [0.049, 0.542, 0, BASE],
      ],
      true,
    );
    lights.turn(
      [x, 0.54, 0],
      [0, 1, 0],
      10,
      [
        [0.048, 0, 0, BLUE],
        [0.047, 0.058, 0.15, BLUE],
        [0.036, 0.068, 1, WHITE],
      ],
      true,
    );
  }
  return { bed: bed.data(), lights: lights.data() };
}

export function createStripModel(scene: Scene) {
  const body = stripGeometry();
  const root = detailedMesh(scene, 'police/strip', body.bed);
  const lamps = detailedMesh(scene, 'police/strip-end', body.lights);
  lamps.parent = root;
  const paint = new StandardMaterial('police/strip-blue', scene);
  lamps.material = paint;
  paint.backFaceCulling = false;
  root.setEnabled(false);
  return {
    place(site: StripSite) {
      root.position.set(site.x, site.y + CLEARANCE_M, site.z);
      root.rotation.set(0, site.yaw, Math.atan(site.grade));
      root.setEnabled(true);
    },
    display(age: number, extent: number) {
      const phase = age % FLASH_S;
      const pulse = phase < 0.11 || (phase > 0.2 && phase < 0.29);
      paint.emissiveColor.set(0.04, pulse ? 0.66 : 0.16, pulse ? 2.45 : 0.51);
      root.scaling.x = 0.1 + 0.9 * extent;
    },
    hide() {
      root.setEnabled(false);
    },
    dispose() {
      root.dispose();
      paint.dispose();
    },
  };
}
