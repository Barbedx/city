// The moving car, the view and the wipers all have to describe the same rendered frame.
// Only the High composite asks for this transform. Keep it outside the weather simulation.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Effect } from '@babylonjs/core/Materials/effect';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { routeBusKind, SHAPES } from '../../bus/seats';
import { seatFrame } from '../../drive/seat-frame';
import type { CarBody } from '../../traffic/car-renderer';
import { weatherNow } from '../../weather/state';
import {
  VAN_SILL_M,
  GLASS_TOP_M,
  COWL_M,
  VAN_PILLAR_M,
  vanRake,
  HEAD_M,
  NOSE_SILL_M,
  RAKE,
  WALL_M,
} from '../bus-windows';
import { busWiperPhase } from '../bus-wipers';
import { WINDSCREENS } from '../cars/car-windscreens';
import { FRAME } from '../light/frame-block';
import { bladeLayout } from '../wiper-motion';

type WetBody = Pick<CarBody, 'model' | 'lean' | 'dent'>;
type Bind = (effect: Effect, camera: Camera) => boolean;
const screens = new WeakMap<Scene, Bind>();

export function bindWindscreen(scene: Scene, effect: Effect, camera: Camera) {
  if (weatherNow.kind !== 'rain' || !screens.get(scene)?.(effect, camera))
    effect.setFloat4('glassRain', 0, 0, 0, 0);
}

// The wiper data covers only the part the rubber can reach. The glass
// continues into the corners, especially on the vans. Half widths near
// sill and roof, then distance from the wiper datum to the header, mm.
// Measured in the same tangent frame against the nearest body level.
const OPENING_MM: Readonly<Record<string, readonly [number, number, number]>> = {
  vaz2107: [689, 595, 469],
  vaz2101: [608, 514, 513],
  vaz2104: [704, 619, 484],
  samara: [562, 498, 510],
  tavria: [708, 606, 525],
  nexia: [734, 576, 722],
  octavia: [706, 571, 733],
  bogdan: [1095, 1050, 1001],
  gazelle: [742, 681, 597],
  jetta: [675, 618, 810],
  inster: [606, 558, 745],
  enyaq: [725, 664, 899],
  jimny: [557, 538, 562],
  microlino: [515, 459, 692],
  smart: [624, 576, 759],
  'octavia-combi': [698, 639, 902],
  'passat-b3': [643, 586, 864],
  cabriolet: [660, 616, 778],
  'police-duster': [696, 619, 704],
  'police-corolla': [669, 580, 903],
  'hero/sedan': [647, 554, 760],
  'hero/cybertruck': [852, 713, 1207],
};

function glassFor(model: string) {
  const bus = routeBusKind(model);
  let screen = WINDSCREENS[model];
  if (bus) {
    const { floor, length, width, van } = SHAPES[bus];
    screen = new Float32Array(32);
    screen.set(
      van
        ? [
            VAN_SILL_M,
            -length / 2 + COWL_M,
            1,
            vanRake(length),
            width / 2 - VAN_PILLAR_M.lower,
            GLASS_TOP_M - VAN_SILL_M,
          ]
        : [
            floor + NOSE_SILL_M,
            -(length - WALL_M) / 2,
            1,
            RAKE,
            (width - 0.135) / 2,
            HEAD_M - NOSE_SILL_M,
          ],
    );
  }
  if (!screen) return null;
  const y = screen[2]!,
    z = screen[3]!,
    tilt = screen[6]!;
  // The first two coordinates are metres across and up the glass. Z is the
  // outward displacement from its chord, including the lean of asymmetric panes.
  const local = Matrix.FromValues(
    1,
    tilt * z,
    -tilt * y,
    0,
    0,
    y,
    z,
    0,
    0,
    z,
    -y,
    0,
    0,
    screen[0]!,
    screen[1]!,
    1,
  );
  const bounds = OPENING_MM[model];
  const edges: [number, number, number, number] = bounds
    ? [bounds[0] / 1000, bounds[1] / 1000, -0.036, bounds[2] / 1000]
    : [screen[4]!, screen[4]!, 0, screen[5]!];
  if (bus && SHAPES[bus].van) edges[1] = SHAPES[bus].width / 2 - VAN_PILLAR_M.upper;
  return { local, screen, edges, profile: screen.subarray(8), layout: bladeLayout(screen) };
}

export function registerWindscreen(
  scene: Scene,
  frame: Float32Array,
  current: () => { mesh: Mesh; model?: string } | null,
  bodyFor: (mesh: Mesh) => WetBody | undefined,
) {
  const world = new Matrix(),
    pose = new Matrix(),
    view = new Matrix(),
    inverse = new Matrix();
  let driver: Mesh | null = null;
  let body: WetBody | undefined;
  let pane: ReturnType<typeof glassFor> = null;
  screens.set(scene, (effect, camera) => {
    const wet = frame[FRAME.halo + 3]!;
    if (wet <= 0) return false;
    const car = current();
    if (!car) return false;
    if (driver !== car.mesh) {
      driver = car.mesh;
      body = bodyFor(driver);
      pane = glassFor(body?.model ?? car.model ?? '');
    }
    if (!pane) return false;
    const { local, screen, layout, profile } = pane;
    const matrix = driver.computeWorldMatrix();
    local.multiplyToRef(body ? seatFrame(matrix, body.lean, world) : matrix, pose);
    pose.multiplyToRef(camera.getViewMatrix(), view);
    view.invertToRef(inverse);
    effect.setMatrix('viewToGlass', inverse);
    effect.setFloat4(
      'glassRain',
      frame[FRAME.eye + 3]!,
      wet,
      body ? body.dent[3]! : busWiperPhase(driver),
      screen[7]!,
    );
    effect.setFloat4('glassEdges', ...pane.edges);
    effect.setFloat4('glassSize', screen[4]!, screen[5]!, layout.park, layout.offset);
    effect.setFloat4('glassBlades', layout.left, layout.reach, layout.right, layout.second);
    effect.setFloatArray4('glassCurve', profile);
    return true;
  });
  return () => {
    screens.delete(scene);
  };
}
