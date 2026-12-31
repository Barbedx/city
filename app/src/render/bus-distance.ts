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
import { busBoxes, detailedMesh, sharedPart, type Box, type Colour } from './bus-parts';
import { busFrame, DARK, LIVERY } from './bus-shell';
import { vanShell } from './minibus';
import { compiling, showShare, showWhole } from './bus-turn';
import { rake } from './bus-windows';
import { LEVEL_TURN_S } from './level-turn';

const LEAVE_M = 48;
const RETURN_M = 42;
/** A slow frame moves a change of bodies on by no more than this, s. */
const LONGEST_STEP_S = 0.05;
const TYRE: Colour = [0.09, 0.091, 0.102];
const STEEL: Colour = [0.617, 0.641, 0.65];

/** Seats as the windows show them, in the colours of the saloon. */
function rowsOf(kind: BusKind): Box[] {
  const coach = kind === 'intercity' || kind === 'sprinter';
  const cloth: Colour = coach ? [0.767, 0.386, 0.193] : [0.139, 0.279, 0.396];
  const h = coach ? 0.754 : 0.566;
  return placesOf(kind)
    .filter(seat => seat.seated)
    .map(seat => [cloth, 0.421, h, 0.121, seat.x, seat.floor + 0.452 + h / 2, seat.z + 0.239]);
}

export function roadBody(kind: BusKind, driver: CarDoor, seats = true) {
  const shape = SHAPES[kind];
  if (shape.van) {
    const van = vanShell(kind, true).body;
    if (seats) van.merge(busBoxes(rowsOf(kind)), true);
    return van;
  }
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
  if (seats) m.boxes.push(...rowsOf(kind));
  data.merge(m.data(), true);
  return rake(data, shape);
}

export function distantBus(root: Mesh, kind: BusKind, driver: CarDoor, near: Mesh[]) {
  const scene = root.getScene();
  let road: Mesh | undefined,
    far = false,
    // How much of the wanted body is drawn; 1 = no change is under way.
    share = 1,
    shown = false;
  const showBoth = () => {
    showShare(road!, share, !far);
    for (const mesh of near) showShare(mesh, share, far);
  };
  const settle = () => {
    share = 1;
    if (road) {
      road.setEnabled(far);
      showWhole(road);
    }
    for (const mesh of near) {
      mesh.setEnabled(!far);
      showWhole(mesh);
    }
  };
  // The simulation can be paused or the last camera can be replaced by an
  // orbit view. Decide after the final camera transform, before culling.
  const before = scene.onBeforeActiveMeshesEvaluationObservable;
  const observer = before.add(() => {
    if (!root.isEnabled()) {
      if (share < 1) settle();
      shown = false;
      return;
    }
    if (share < 1) {
      if ((far ? [road!] : near).some(compiling)) return;
      share += Math.min(scene.getEngine().getDeltaTime() / 1000, LONGEST_STEP_S) / LEVEL_TURN_S;
      if (share < 1) showBoth();
      else settle();
      return;
    }
    const eye = scene.activeCamera?.globalPosition;
    const range = far ? RETURN_M : LEAVE_M;
    const away =
      !!eye &&
      (eye.x - root.position.x) ** 2 +
        (eye.y - root.position.y) ** 2 +
        (eye.z - root.position.z) ** 2 >
        range * range;
    // Whoever comes into being has nothing to change from.
    if (shown && far !== away) share = 0;
    shown = true;
    if (far === away) return;
    far = away;
    if (!road) {
      road = sharedPart(scene, 'bus/road', kind, () =>
        detailedMesh(scene, 'bus/road', roadBody(kind, driver)),
      );
      road.parent = root;
    }
    if (share === 1) return settle();
    road.setEnabled(true);
    for (const mesh of near) mesh.setEnabled(true);
    showBoth();
  });
  root.onDisposeObservable.addOnce(() => before.remove(observer));
}
