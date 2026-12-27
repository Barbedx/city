// Passenger doors plug out and then slide apart. The driver's door swings on
// its front hinge. Keep these transforms only while a door is moving and draw
// all solid panels in one shared batch at either end of the passenger stroke.
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { DOOR_WIDTH_M, SHAPES } from '../bus/seats';
import type { BusKind } from '../bus/types';
import type { CarDoor } from '../traffic/car-doors';
import { boxMesh, sharedPart, detailedMesh, type Box } from './bus-parts';
import { DARK, LIVERY } from './bus-shell';
import { WALL_M, SILL_M, HEAD_M, cabWindow, glazing, type Leaf } from './bus-windows';

function batch(panel: Mesh, pivot: Mesh, leaves: Leaf[]) {
  // Extract copies. Door buffers are still shared by the moving assemblies.
  function part(mesh: Mesh, at: Mesh) {
    const { x, y, z } = at.position;
    return VertexData.ExtractFromMesh(mesh, true, true).transform(Matrix.Translation(x, y, z));
  }
  const data = part(panel, pivot);
  data.merge(
    leaves.map(({ mesh }) => part(mesh, mesh)),
    true,
  );
  return data;
}

export function busDoors(root: Mesh, kind: BusKind, driver: CarDoor) {
  const scene = root.getScene();
  const shape = SHAPES[kind];
  const { width, floor: f } = shape;
  const paint = LIVERY[kind];
  const driverPivot = new Mesh('bus/driver-door', scene);
  driverPivot.parent = root;
  driverPivot.position.set(-width / 2 + 0.04, 0, driver.hinge);
  const doorLength = driver.end - driver.hinge;
  const middle = doorLength / 2;
  const apron = Math.min(f - 0.19, 0.31);
  const postY = f + (HEAD_M + SILL_M) / 2;
  const paintBelow = paint.grille ? paint.body : paint.band;
  const doorPanel = sharedPart(scene, 'bus/driver-panel', kind, () =>
    boxMesh(scene, 'bus/driver-panel', [
      ...(paint.grille
        ? [[paint.band, WALL_M + 0.02, 0.061, doorLength, 0, f + 0.656, middle] as Box]
        : []),
      [paintBelow, WALL_M, SILL_M + apron, doorLength, 0, f + (SILL_M - apron) / 2, middle],
      [DARK, WALL_M + 0.015, 0.058, doorLength, 0, f + SILL_M, middle],
      [DARK, WALL_M + 0.009, 0.051, doorLength, 0, f + HEAD_M, middle],
      [DARK, WALL_M, 0.022, doorLength, 0, f + HEAD_M - 0.24, middle],
      [DARK, 0.026, 0.091, 0.207, -0.038, f + 0.527, doorLength - 0.205],
      [[0.56, 0.59, 0.61], 0.023, 0.031, 0.164, -0.052, f + 0.548, doorLength - 0.21],
      [DARK, 0.02, SILL_M + apron, 0.01, -0.03, f + (SILL_M - apron) / 2, 0.005],
      [DARK, 0.02, SILL_M + apron, 0.01, -0.03, f + (SILL_M - apron) / 2, doorLength - 0.005],
      [DARK, WALL_M, HEAD_M - SILL_M, 0.07, 0, postY, 0.04],
      [DARK, WALL_M, HEAD_M - SILL_M, 0.07, 0, postY, doorLength - 0.04],
    ]),
  );
  doorPanel.parent = driverPivot;
  const doorGlass = sharedPart(scene, 'bus/driver-glass', kind, () =>
    cabWindow(scene, doorLength, f),
  );
  doorGlass.parent = driverPivot;

  const leaves: Leaf[] = [];
  const x = width / 2 - 0.04;
  for (const door of shape.doors) {
    for (const way of [-1, 1] as const) {
      const leaf = DOOR_WIDTH_M / 2;
      const mesh = sharedPart(scene, 'bus/door', kind, () =>
        boxMesh(scene, 'bus/door', [
          [paintBelow, 0.05, 0.64, leaf, 0, f + 0.13, 0],
          [DARK, 0.065, 0.07, leaf, 0, f + 0.47, 0],
          [DARK, 0.055, 0.055, leaf, 0, f - 0.21, 0],
          [DARK, 0.06, HEAD_M, 0.07, 0, f + HEAD_M / 2, -leaf / 2 + 0.035],
          [DARK, 0.06, HEAD_M, 0.07, 0, f + HEAD_M / 2, leaf / 2 - 0.035],
          [DARK, 0.06, 0.1, leaf, 0, f + HEAD_M - 0.05, 0],
          [DARK, 0.06, 0.08, leaf, 0, f + 1, 0],
          [[0.874, 0.602, 0.046], 0.026, 0.636, 0.023, -0.047, f + 0.98, leaf / 2 - 0.093],
          [[0.874, 0.602, 0.046], 0.026, 0.636, 0.023, -0.047, f + 0.98, -leaf / 2 + 0.093],
        ]),
      );
      mesh.parent = root;
      const z = door + (way * leaf) / 2;
      mesh.position.set(x, 0, z);
      leaves.push({ mesh, z, way });
    }
  }

  const moveGlass = glazing(root, shape, driver, leaves);

  const ends: (Mesh | undefined)[] = [];
  let position = 0,
    state = -1;
  function show() {
    const next = driverPivot.rotation.y === 0 && (position === 0 || position === 1) ? position : -1;
    if (state === next) return;
    if (state !== -1) ends[state]?.setEnabled(false);
    state = next;
    if (next !== -1) {
      let visible = ends[next];
      if (!visible) {
        const name = next ? 'bus/open' : 'bus/closed';
        visible = sharedPart(scene, name, kind, () =>
          detailedMesh(scene, name, batch(doorPanel, driverPivot, leaves)),
        );
        visible.parent = root;
        ends[next] = visible;
      }
      visible.setEnabled(true);
    }
    doorPanel.setEnabled(next === -1);
    for (const { mesh } of leaves) mesh.setEnabled(next === -1);
  }
  show();
  return {
    slide(open: number) {
      if (position === open) return;
      position = open;
      moveGlass(open);
      show();
    },
    swing(angle: number) {
      driverPivot.rotation.y = -angle;
      show();
    },
  };
}
