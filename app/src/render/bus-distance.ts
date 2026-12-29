// At 50 m a full tyre spans about 18 pixels on a 720p display. The distant
// fleet keeps the same silhouette, livery, windows, signals and moving doors.
// The deck, cabin and four wheels are part of the shared body geometry.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { BUS_TYRE_WIDTH_M, busAxles, halfTrack } from '../bus/ground';
import { placesOf, SHAPES } from '../bus/seats';
import type { BusKind } from '../bus/types';
import type { CarDoor } from '../traffic/car-doors';
import { busBracket } from './bus-mirrors';
import { BusDetails } from './bus-details';
import { WHEEL_M } from './bus-panels';
import { detailedMesh, sharedPart, type Colour } from './bus-parts';
import { busFrame, DARK, LIVERY } from './bus-shell';
import { vanShell } from './minibus';
import { rake } from './bus-windows';

const LEAVE_M = 48;
const RETURN_M = 42;
const TYRE: Colour = [0.09, 0.091, 0.102];
const STEEL: Colour = [0.617, 0.641, 0.65];

export function roadBody(kind: BusKind, driver: CarDoor, seats = true) {
  const shape = SHAPES[kind];
  if (shape.van) return vanShell(kind, true).body;
  const { length, width, floor: f } = shape;
  const { grille: coach, body, band } = LIVERY[kind];
  const data = busFrame(kind, shape, driver);
  const m = new BusDetails();
  const e = BUS_TYRE_WIDTH_M / 2,
    end = length / 2;
  for (const s of [-1, 1]) {
    const side = (s * width) / 2;
    const mount = busBracket(shape, s);
    const reach = -end - mount.z;
    for (const z of busAxles(length))
      m.turn(
        [s * halfTrack(width), WHEEL_M, z],
        [s, 0, 0],
        16,
        [
          [WHEEL_M - 0.037, -e, -0.73, TYRE],
          [WHEEL_M, e - 0.045, 0, TYRE],
          [WHEEL_M - 0.053, e, 1, TYRE],
          [0.293, e, 1, TYRE],
          [0.272, e, 1, STEEL],
          [0.081, e + 0.016, 1, [0.39, 0.413, 0.429]],
        ],
        true,
      );
    if (coach) m.boxes.push([band, 0.015, 0.061, length, side, f + 0.656, 0]);
    m.boxes.push(
      [DARK, 0.23, 0.538, 0.146, mount.x, mount.y - 0.339, mount.z],
      [DARK, 0.27, 0.051, reach + 0.049, side + s * 0.108, f + 1.939, -end - reach / 2 + 0.02],
      [DARK, 0.019, 0.286, 1.096, side, f + 0.214, end - 0.987],
      [coach ? body : DARK, width, 0.211, 0.131, 0, f - 0.112, s * (end + 0.026)],
    );
    for (const d of [-1, 1]) {
      const y = f + (d > 0 ? 0.167 : 0.218);
      m.boxes.push(
        [DARK, 0.511, 0.248, 0.055, s * 0.932, y, d * (end + 0.045)],
        [[0.88, 0.304, 0.022], 0.114, 0.186, 0.033, s * 1.104, y, d * (end + 0.085)],
      );
    }
  }
  m.boxes.push([DARK, 2.01, 0.359, 0.054, 0, f + 0.794, end + 0.042]);
  const cloth: Colour = coach ? [0.767, 0.386, 0.193] : [0.139, 0.279, 0.396];
  if (seats)
    for (const seat of placesOf(kind)) {
      if (!seat.seated) continue;
      const h = coach ? 0.754 : 0.566;
      m.boxes.push([cloth, 0.421, h, 0.121, seat.x, seat.floor + 0.452 + h / 2, seat.z + 0.239]);
    }
  data.merge(m.data(), true);
  return rake(data, shape);
}

export function distantBus(root: Mesh, kind: BusKind, driver: CarDoor, near: Mesh[]) {
  const scene = root.getScene();
  let road: Mesh | undefined,
    far = false;
  // The simulation can be paused or the last camera can be replaced by an
  // orbit view. Decide after the final camera transform, before culling.
  const before = scene.onBeforeActiveMeshesEvaluationObservable;
  const observer = before.add(() => {
    if (!root.isEnabled()) return;
    const eye = scene.activeCamera?.globalPosition;
    const range = far ? RETURN_M : LEAVE_M;
    const away =
      !!eye &&
      (eye.x - root.position.x) ** 2 +
        (eye.y - root.position.y) ** 2 +
        (eye.z - root.position.z) ** 2 >
        range * range;
    if (far !== away) {
      far = away;
      if (!road) {
        road = sharedPart(scene, 'bus/road', kind, () =>
          detailedMesh(scene, 'bus/road', roadBody(kind, driver)),
        );
        road.parent = root;
      }
      road.setEnabled(far);
      for (const mesh of near) mesh.setEnabled(!far);
    }
  });
  root.onDisposeObservable.addOnce(() => before.remove(observer));
}
