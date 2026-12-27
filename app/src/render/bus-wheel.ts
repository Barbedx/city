import type { Scene } from '@babylonjs/core/scene';
import { BUS_TYRE_WIDTH_M } from '../bus/ground';
import { BusDetails } from './bus-details';
import { detailedMesh, type Colour } from './bus-parts';
import { WHEEL_M } from './bus-panels';

const TYRE: Colour = [0.077, 0.079, 0.084];
const TREAD: Colour = [0.119, 0.12, 0.128];
const STEEL: Colour = [0.654, 0.667, 0.682];
const LIP: Colour = [0.832, 0.856, 0.873];
const HUB: Colour = [0.285, 0.306, 0.32];
const SHADOW: Colour = [0.033, 0.036, 0.042];
const X = [1, 0, 0] as const;
const ORIGIN = [0, 0, 0] as const;
const SEGMENTS = 32;

/** The outside face points along +x. One shared profile is mirrored for the left wheels. */
export function wheelMesh(scene: Scene, name: string) {
  const m = new BusDetails();
  const e = BUS_TYRE_WIDTH_M / 2,
    r = WHEEL_M;
  m.turn(
    ORIGIN,
    X,
    SEGMENTS,
    [
      [0.303, -e, -1, TYRE],
      [r - 0.058, -e, -0.967, TYRE],
      [r, -e + 0.055, 0, TREAD],
      [r, -0.038, 0, TYRE],
      [r - 0.013, -0.024, -0.42, SHADOW],
      [r, -0.018, 0, TYRE],
      [r, e - 0.046, 0, TREAD],
      [r - 0.014, e - 0.013, 0.64, TYRE],
      [r - 0.053, e, 0.94, TREAD],
      [0.363, e + 0.002, 1, TYRE],
      [0.329, e - 0.009, 0.87, TREAD],
      [0.29, e - 0.012, 1, TYRE],
      [0.294, e + 0.003, 0.921, STEEL],
      [0.27, e + 0.005, 1, LIP],
      [0.255, e - 0.022, 0.54, HUB],
      [0.245, e - 0.033, 0.87, STEEL],
      [0.187, e - 0.012, 0.846, STEEL],
      [0.144, e - 0.024, 1, HUB],
      [0.12, e - 0.014, 0.463, STEEL],
      [0.114, e + 0.024, 0.817, STEEL],
      [0.098, e + 0.028, 1, LIP],
      [0.079, e + 0.029, 1, HUB],
    ],
    true,
  );
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4,
      b = a + Math.PI / 8;
    const hole = [0, 0.213 * Math.sin(a), 0.213 * Math.cos(a)] as const;
    m.turn(
      hole,
      X,
      8,
      [
        [0.031, e - 0.011, 0.8, HUB],
        [0.025, e - 0.006, 1, SHADOW],
      ],
      true,
    );
    const lug = [0, 0.157 * Math.sin(b), 0.157 * Math.cos(b)] as const;
    m.turn(
      lug,
      X,
      6,
      [
        [0.023, e - 0.018, 0, SHADOW],
        [0.019, e + 0.002, 0.472, STEEL],
        [0.014, e + 0.006, 1, LIP],
      ],
      true,
    );
  }
  return detailedMesh(scene, name, m.data());
}
