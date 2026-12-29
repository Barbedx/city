import '../render/babylon-side-effects';
import { studioRides } from './rides';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import { createBusModel, type BusModel } from '../render/bus-mesh';
import { GROUND_FLEET } from '../render/army/fleet';
import { routeBusKind } from '../bus/seats';
import { BUILT_IN_CARS, createPageCars } from '../render/cars/page-cars';
import { attachHeightfield } from '../render/city-heightfield';
import { createCityRenderer } from '../render/city/city-renderer';
import { packPage } from '../render/city/page-pack';
import type { SourcePart } from '../render/city/page-source';
import { planThings } from '../render/city/page-things';
import { installBabylonLight } from '../render/light/babylon-light';
import { FRAME } from '../render/light/frame-block';
import { HOUR_LOOKS, type HourLook } from '../render/light/hour-look';
import { seasonNow } from '../season/state';
import { createFeatureList } from '../render/pace/features';
import { doorOf } from '../traffic/car-doors';
import { packLamps, packPaint } from '../traffic/car-instances';
import { carRenderer, type CarBody } from '../traffic/car-renderer';

const FLOOR_M = 100;
const MAP_PIXELS = 16;
const ORBIT_AZIMUTH = -2.47;
const ORBIT_ELEVATION = 1.22;
const FRAME_MARGIN = 1.18;
const FLOOR_MATERIALS: Record<string, string> = {
  asphalt: 'road_major',
  pavers: 'sidewalk',
  dirt: 'road_dirt',
  grass: 'green_lawn',
  snow: 'terrain',
};

function flatHeightfield(scene: Scene): void {
  const rgba = new Uint8Array(MAP_PIXELS ** 2 * 4);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  attachHeightfield(scene, {
    rgba,
    meta: {
      image: '',
      size: MAP_PIXELS,
      x0: -FLOOR_M / 2,
      z0: -FLOOR_M / 2,
      width: FLOOR_M,
      depth: FLOOR_M,
      heightScale: 1,
      groundMin: 0,
      groundRange: 1,
    },
  });
}

const dawn: HourLook = {
  ...HOUR_LOOKS.dusk,
  towards: [-HOUR_LOOKS.dusk.towards[0], HOUR_LOOKS.dusk.towards[1], -HOUR_LOOKS.dusk.towards[2]],
};

export async function mountStudioScene(canvas: HTMLCanvasElement) {
  const engine = new Engine(canvas, true, { stencil: true });
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new ArcRotateCamera(
    'studio-orbit',
    ORBIT_AZIMUTH,
    ORBIT_ELEVATION,
    8,
    Vector3.Zero(),
    scene,
  );
  camera.minZ = 0.04;
  camera.maxZ = 150;
  camera.fov = 0.58;
  camera.upperBetaLimit = Math.PI * 0.495;
  camera.lowerBetaLimit = 0.12;
  camera.panningSensibility = 0;
  camera.wheelDeltaPercentage = 0.03;
  camera.attachControl(canvas, true);
  scene.activeCamera = camera;
  flatHeightfield(scene);
  const light = installBabylonLight(scene, false);
  const renderer = await createCityRenderer({
    scene,
    root: '/okhtyrka',
    hour: HOUR_LOOKS.day,
    surfacePixels: 256,
    reliefPixels: 128,
    sunMapPixels: 512,
    smallReach: 50,
    reliefReach: 35,
    lean: false,
    heightsReady: Promise.resolve(),
    features: createFeatureList(),
    uploadBytes: 4 * 1024 * 1024,
    onProblem: message => console.warn(message),
  });
  light.join(renderer);
  renderer.openEnd();
  const cars = createPageCars({
    scene,
    context: renderer.context,
    quality: 'high',
    refreshSun: renderer.refreshSun,
    onProblem: message => console.warn(message),
  });
  renderer.add(cars.layer);

  const boundsMaterial = new StandardMaterial('marker/studio-bounds', scene);
  boundsMaterial.fillMode = Material.WireFrameFillMode;
  boundsMaterial.disableLighting = true;
  boundsMaterial.emissiveColor.set(0.8, 0.65, 0.38);
  const bounds = CreateBox('studio-bounds', { size: 1 }, scene);
  bounds.material = boundsMaterial;
  bounds.setEnabled(false);

  let body: CarBody | null = null;
  let bus: BusModel | null = null;
  let military: { dispose(): void } | null = null;
  let door = 0;
  let doorTarget = 0;
  let spin = false;
  let boundsShown = false;
  let readySun = () => true;
  let surfaceRevision = 0;
  let beam = 0;
  let nose = 0;

  async function setSurface(surface: string): Promise<void> {
    const revision = ++surfaceRevision;
    const name = FLOOR_MATERIALS[surface] ?? FLOOR_MATERIALS.asphalt!;
    const edge = FLOOR_M / 2;
    const part: SourcePart = {
      node: 'studio-floor',
      material: name,
      look: 0,
      positions: new Float32Array([-edge, 0, -edge, -edge, 0, edge, edge, 0, edge, edge, 0, -edge]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
      uv: null,
      ambient: null,
      indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    };
    const page = packPage(
      {
        parts: [part],
        looks: [{ name, colour: [1, 1, 1, 1], metal: 0, rough: 0.9, glow: [0, 0, 0], image: null }],
      },
      planThings([part]),
      { id: 'studio-floor', variant: 'near', bounds: [-edge, -edge, edge, edge] },
      () => 0,
    );
    await renderer.put(
      page,
      () => revision === surfaceRevision,
      () => {
        seasonNow.winter = surface === 'snow';
      },
    );
  }

  function updateBeam(): void {
    const { values } = renderer.context.frame;
    values.set([0, 0, nose, beam], FRAME.beamAt);
    values.set([0, -1, 0], FRAME.beamTo);
  }

  function setTime(time: string): void {
    const hour =
      time === 'dawn' ? dawn : (HOUR_LOOKS[time as keyof typeof HOUR_LOOKS] ?? HOUR_LOOKS.day);
    renderer.setHour(hour);
    beam = hour.beam;
    updateBeam();
    readySun = renderer.prepareSun(hour.towards);
    scene.clearColor = new Color4(...hour.horizon, 1);
  }

  const rides = await studioRides(scene);
  const floor = setSurface('asphalt');
  setTime('day');
  const observer = new ResizeObserver(() => engine.resize());
  observer.observe(canvas);
  engine.runRenderLoop(() => {
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
    if (spin) rides.step(dt);
    if (spin) camera.alpha += dt * 0.48;
    door += Math.sign(doorTarget - door) * Math.min(dt * 2.5, Math.abs(doorTarget - door));
    if (body) body.lean[3] = door * 1.12;
    bus?.set(door, 0);
    renderer.prepareFrame();
    if (readySun()) renderer.swapSun();
    scene.render();
  });

  const [library] = await Promise.all([cars.library, renderer.ready(), floor]);
  const bodies = carRenderer(scene);

  function clearVehicle(): void {
    rides.clear();
    if (body) {
      bodies.removeBody(body);
      body.mesh.dispose();
      body = null;
    }
    military?.dispose();
    military = null;
    bus?.dispose();
    bus = null;
  }

  function reset({
    width,
    height,
    length,
  }: {
    width: number;
    height: number;
    length: number;
  }): void {
    // The vertical field of view is fixed. Fit the three-quarter view to the actual canvas width.
    const horizontal =
      Math.abs(Math.cos(ORBIT_AZIMUTH)) * length + Math.abs(Math.sin(ORBIT_AZIMUTH)) * width;
    const halfFrame = Math.tan(camera.fov / 2) * engine.getAspectRatio(camera);
    const radius = Math.max(
      rides.active() ? Math.max(height * 3.12, length * 1.93, width * 2.59) : 0,
      length * (length > 5 ? 1.66 : 1.47),
      (FRAME_MARGIN * horizontal) / (2 * halfFrame),
    );
    camera.setTarget(new Vector3(0, height * 0.45, 0));
    camera.alpha = ORBIT_AZIMUTH;
    camera.beta = ORBIT_ELEVATION;
    camera.radius = radius;
    camera.lowerRadiusLimit = width * 0.65;
    camera.upperRadiusLimit = radius * 3;
  }

  return {
    specs: library.specs,
    rides: rides.entries,
    triangles: cars.triangles,
    show(id: string, size: { width: number; height: number; length: number }) {
      clearVehicle();
      door = doorTarget = 0;
      const kind = routeBusKind(id);
      const army = Object.values(GROUND_FLEET).find(v => v.id === id);
      if (rides.show(id)) {
        // The rig has no doors, headlight beam or car paint slots.
      } else if (army) military = army.create(scene);
      else if (kind) {
        const coach = kind === 'intercity' || kind === 'sprinter';
        bus = createBusModel(scene, kind, coach ? '101' : '1', coach ? 'Суми' : 'Охтирка');
      } else {
        const builtIn = BUILT_IN_CARS.find(v => v.id === id);
        const spec =
          library.spec(id) ??
          (builtIn ? { ...builtIn.size, kind: 'sedan' as const, paint: undefined } : null);
        const mesh = library.createMesh(id, 'studio-car');
        if (!spec || !mesh) throw new Error(`Car missing in City: ${id}`);
        const look = new Float32Array([
          packPaint(spec.paint ?? [0.62, 0.64, 0.66]),
          0,
          0,
          packLamps(true, 0, 0),
        ]);
        body = {
          mesh,
          size: spec,
          model: id,
          look,
          dent: new Float32Array([0, 0, 0, 1]),
          lean: new Float32Array(4),
          lights: true,
        };
        bodies.addBody(body);
      }
      nose = -0.48 * size.length;
      updateBeam();
      bounds.scaling.set(size.width, size.height, size.length);
      bounds.position.y = size.height / 2;
      bounds.setEnabled(boundsShown);
      reset(size);
      renderer.refreshSun();
    },
    setPaint(r: number, g: number, b: number) {
      if (body) body.look[0] = packPaint([r, g, b]);
    },
    setLevel(level: number) {
      if (body) body.detailLevel = level;
    },
    setBounds(shown: boolean) {
      boundsShown = shown;
      bounds.setEnabled(shown);
    },
    setDoors(open: boolean) {
      doorTarget = Number(open);
    },
    canOpen: (id: string) => Boolean(doorOf(id)),
    setSpin(on: boolean) {
      spin = on;
    },
    setSurface,
    setTime,
    reset,
    dispose() {
      observer.disconnect();
      engine.stopRenderLoop();
      clearVehicle();
      renderer.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}
