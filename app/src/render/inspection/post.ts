import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { ARM_M, VAN_LENGTH_M, VAN_WIDTH_M, type Post, type Place } from '../../inspection/roadside';
import { BusDetails } from '../bus-details';
import { detailedMesh, type Colour } from '../bus-parts';
import { groundShades } from '../light/page-light-state';
import { panelVan } from './van';
import { BLACK, OLIVE, EDGE, LOW } from './van-fittings';

const WHITE: Colour = [0.951, 0.958, 0.941];
const RED: Colour = [0.925, 0.081, 0.043];
const STEEL: Colour = [0.401, 0.432, 0.479];
const YELLOW: Colour = [0.98, 0.73, 0.12];
const TURQUOISE: Colour = [0.134, 0.887, 0.727];
const HINGE_M = 1.04;
const LIFT_RAD = 1.444;
const BLINK_S = 1.21;

export function checkpointKit() {
  const feet = new BusDetails(),
    arm = new BusDetails();
  const pivot = ARM_M / 2;
  feet.boxes.push(
    [BLACK, 0.42, 0.116, 0.432, pivot, 0.063, 0],
    [YELLOW, 0.273, 1.005, 0.284, pivot, 0.62, 0],
    [STEEL, 0.287, 0.124, 0.291, pivot, 1.157, 0],
    [BLACK, 0.19, 0.17, 0.036, pivot, 0.852, 0.154],
  );
  for (let i = 0; i < 3; i++)
    feet.boxes.push([BLACK, 0.28, 0.069, 0.294, pivot, 0.31 + i * 0.17, 0]);
  arm.boxes.push(
    [WHITE, ARM_M, 0.123, 0.065, -pivot, 0, 0],
    [STEEL, ARM_M, 0.016, 0.077, -pivot, -0.064, 0],
  );
  for (let i = 0; i < 8; i++) arm.boxes.push([RED, 0.195, 0.125, 0.07, -0.167 - i * 0.374, 0, 0]);
  arm.turn(
    [0, 0, 0],
    [0, 0, 1],
    14,
    [
      [0.109, -0.066, 0, BLACK],
      [0.103, 0.051, 0, STEEL],
      [0.075, 0.064, 1, BLACK],
      [0.033, 0.074, 1, WHITE],
    ],
    true,
  );
  // A small octagonal stop sign, with a folded rim and raised letters.
  feet.tube(STEEL, 0.026, [pivot, 1.12, -0.035], [pivot, 1.753, -0.035], 8);
  feet.turn(
    [pivot, 1.69, 0],
    [0, 0, 1],
    8,
    [
      [0.323, -0.02, 0, STEEL],
      [0.323, 0.009, 0, WHITE],
      [0.3, 0.013, 1, WHITE],
      [0.292, 0.016, 1, RED],
    ],
    true,
  );
  for (const [i, mask] of [13, 1, 15, 7].entries()) {
    const x = pivot + (i - 1.5) * 0.111;
    feet.boxes.push([WHITE, 0.088, 0.019, 0.016, x, 1.75, 0.026]);
    if (i === 1) feet.boxes.push([WHITE, 0.02, 0.135, 0.016, x, 1.69, 0.026]);
    if (mask & 2) feet.boxes.push([WHITE, 0.019, 0.137, 0.016, x + 0.035, 1.69, 0.026]);
    if (mask & 4) feet.boxes.push([WHITE, 0.019, 0.137, 0.016, x - 0.035, 1.69, 0.026]);
    if (mask & 8) feet.boxes.push([WHITE, 0.088, 0.019, 0.016, x, 1.63, 0.026]);
  }
  for (const x of [-pivot, pivot]) {
    const z = x > 0 ? -0.81 : 0;
    feet.boxes.push([BLACK, 0.281, 0.055, 0.281, x, 0.034, z]);
    feet.turn(
      [x, 0.05, z],
      [0, 1, 0],
      9,
      [
        [0.108, 0, 0, RED],
        [0.083, 0.173, 0.1, RED],
        [0.082, 0.176, 0.1, WHITE],
        [0.073, 0.258, 0.1, WHITE],
        [0.073, 0.259, 0.1, RED],
        [0.041, 0.487, 0.1, RED],
      ],
      true,
    );
  }
  return { feet: feet.data(), arm: arm.data() };
}

function supplyKit() {
  const crate = new BusDetails();
  crate.boxes.push(
    [LOW, 0.71, 0.403, 0.487, 0, 0.251, 0],
    [OLIVE, 0.742, 0.114, 0.507, 0, 0.486, 0],
    [EDGE, 0.664, 0.033, 0.437, 0, 0.552, 0],
  );
  for (const s of [-1, 1]) {
    crate.boxes.push(
      [BLACK, 0.054, 0.524, 0.526, s * 0.251, 0.311, 0],
      [STEEL, 0.103, 0.124, 0.018, s * 0.251, 0.406, 0.273],
      [WHITE, 0.052, 0.214, 0.018, 0, 0.278, s * 0.248],
      [WHITE, 0.217, 0.051, 0.018, 0, 0.278, s * 0.248],
    );
  }
  crate.turn([0, 0, 0], [0, 1, 0], 28, [
    [0.791, 0.059, 0, TURQUOISE],
    [0.79, 0.088, 0, TURQUOISE],
    [0.737, 0.088, 1, TURQUOISE],
  ]);
  return crate.data();
}

export function createPostModel(scene: Scene, site: Post) {
  const { van, stop } = site;
  const kit = panelVan();
  const body = detailedMesh(scene, 'inspection/van', kit.body);
  body.position.set(van.x, van.y, van.z);
  body.rotation.set(van.pitch, van.yaw, van.roll);
  groundShades(scene)?.follow(body, { length: VAN_LENGTH_M, width: VAN_WIDTH_M, height: 1.95 });
  const light = detailedMesh(scene, 'inspection/lamps', kit.lamps);
  const bulbs = new StandardMaterial('inspection/lighting', scene);
  bulbs.backFaceCulling = false;
  light.material = bulbs;
  light.parent = body;
  const amber = detailedMesh(scene, 'inspection/indicators', kit.indicators);
  amber.parent = body;
  const blinker = new StandardMaterial('inspection/amber', scene);
  amber.material = blinker;
  blinker.backFaceCulling = false;
  detailedMesh(scene, 'inspection/windows', kit.glass, true).parent = body;
  const desk = site.kind === 'gate' ? checkpointKit() : null;
  const base = desk && detailedMesh(scene, 'inspection/base', desk.feet);
  const beam = desk && detailedMesh(scene, 'inspection/arm', desk.arm);
  if (base && beam) {
    base.position.set(stop.x, stop.y, stop.z);
    base.rotation.y = stop.yaw;
    beam.parent = base;
    beam.position.set(ARM_M / 2, HINGE_M, 0.219);
    groundShades(scene)?.follow(base, {
      width: 0.54,
      length: 0.57,
      height: 1,
      centre: [ARM_M / 2, 0],
    });
  }
  let supply: typeof body | undefined;
  return {
    display(time: number, dark: boolean, raised: number, drop: Place | null) {
      const blend = dark ? 1 : 0.24;
      const signal = time % BLINK_S < 0.44 ? 2.4 : 0.08;
      blinker.emissiveColor.set(signal, signal * 0.55, 0.045);
      bulbs.emissiveColor.set(blend, blend * 0.98, blend * 0.88);
      if (beam) beam.rotation.z = -raised * LIFT_RAD;
      if (drop) {
        if (!supply) {
          supply = detailedMesh(scene, 'inspection/supplies', supplyKit());
          groundShades(scene)?.follow(supply, { width: 0.78, length: 0.6, height: 0.56 });
        }
        supply.setEnabled(true);
        supply.position.set(drop.x, drop.y, drop.z);
        supply.rotation.y = drop.yaw;
      } else supply?.setEnabled(false);
    },
    dispose() {
      body.dispose();
      base?.dispose();
      supply?.dispose();
      blinker.dispose();
      bulbs.dispose();
    },
  };
}
