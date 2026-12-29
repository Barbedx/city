import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { DOOR_WIDTH_M, SHAPES } from '../bus/seats';
import type { BusKind } from '../bus/types';
import type { CarDoor } from '../traffic/car-doors';
import { boxMesh, sharedPart, type Box } from './bus-parts';
import { DARK, LIVERY } from './bus-shell';
import { VAN_SILL_M, GLASS_TOP_M } from './bus-windows';

// Driver's door swings from the front jamb. The passenger door comes out of
// the seals first, then travels along a runner over the rear wheel.
export function vanDoor(kind: BusKind, driver: CarDoor, sliding: boolean) {
  const { body, band } = LIVERY[kind];
  const side = sliding ? 1 : -1;
  const span = sliding ? DOOR_WIDTH_M : driver.end - driver.hinge;
  const z = span / 2;
  const sill = VAN_SILL_M,
    top = GLASS_TOP_M;
  const bottom = sliding ? 0.3 : 0.82;
  const panels: Box[] = [
    [body, 0.045, sill - bottom, span, 0, (sill + bottom) / 2, z],
    [band, 0.056, kind === 'ruta' ? 0.183 : 0.043, span, 0, 1.011, z],
    [DARK, 0.069, 0.082, span, 0, 0.912, z],
    [DARK, 0.064, 0.057, span, 0, sill, z],
    [DARK, 0.053, 0.053, span, 0, top, z],
    [DARK, 0.034, 0.054, 0.174, side * 0.04, 1.065, sliding ? 0.16 : span - 0.16],
  ];
  for (const edge of [0.026, span - 0.026])
    panels.push(
      [DARK, 0.051, top - sill, 0.052, 0, (sill + top) / 2, edge],
      [DARK, 0.05, sill - bottom, 0.011, 0, (sill + bottom) / 2, edge],
    );
  const glass: Box[] = [
    [[0.1, 0.18, 0.24], 0.014, top - sill, span - 0.046, 0, (top + sill) / 2, z],
  ];
  return {
    panels,
    glass,
    x: side * (SHAPES[kind].width / 2 - 0.021),
    z: sliding ? SHAPES[kind].doors[0]! - z : driver.hinge,
  };
}
export function vanDoors(root: Mesh, kind: BusKind, driver: CarDoor) {
  const scene = root.getScene();
  function door(sliding: boolean) {
    const { panels, glass, x, z } = vanDoor(kind, driver, sliding);
    const name = sliding ? 'bus/slider' : 'bus/cab';
    const panel = sharedPart(scene, name, kind, () => boxMesh(scene, name, panels));
    panel.position.set(x, 0, z);
    panel.parent = root;
    sharedPart(scene, name + '-glass', kind, () =>
      boxMesh(scene, name + '-glass', glass, true),
    ).parent = panel;
    return { panel, x, z };
  }
  const cab = door(false),
    entry = door(true);
  return {
    slide(open: number) {
      entry.panel.position.set(
        entry.x + 0.112 * Math.min(1, open * 6),
        0,
        entry.z + DOOR_WIDTH_M * open,
      );
    },
    swing(angle: number) {
      cab.panel.rotation.y = -angle;
    },
  };
}
