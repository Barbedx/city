import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { busEntry } from '../../src/app/bus-entry';
import type { FleetCar } from '../../src/drive/car-fleet';
import { DRIVER_X_M, driverSeat, routeBusModel, SHAPES } from '../../src/bus/seats';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import { rotate } from '../../src/render/avatars/crowd-math';
import { ROW_FLOATS, type CrowdRenderer } from '../../src/render/avatars/crowd-renderer';
import { createCrowdRowPool } from '../../src/render/avatars/crowd-rows';
import { BONE } from '../../src/render/avatars/people-bones';
import { addMoves, parseClips } from '../../src/render/avatars/people-clips';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';
import { driverKey } from '../../src/render/pedestrian-guests';
import { CROWD_BUDGET } from '../../src/render/pedestrian-lod';
import { createBusDrivers, type BusDrivers } from '../../src/render/bus-drivers';
import {
  RIM_FROM_NOSE_M,
  RIM_ABOVE_FLOOR_M,
  RIM_RADIUS_M,
  COLUMN_ANGLE_RAD,
} from '../../src/render/bus-dashboard';

const read = (file: string) =>
  Bun.file(import.meta.dir + '/../../public/people/' + file + '.bin').bytes();

test('the scheduled driver holds the wheel on slopes and releases the crowd row after takeover', async () => {
  const engine = new NullEngine(),
    scene = new Scene(engine),
    root = new Mesh('bus', scene);
  try {
    const data = await parseCrowd(await read('crowd/crowd'), MeshoptDecoder);
    const clips = parseClips(await read('clips'));
    const rows = new Float32Array(ROW_FLOATS);
    let parts = 0;
    const renderer = {
      rows,
      setLook() {},
      setGround() {},
      add() {
        parts++;
      },
    } as unknown as CrowdRenderer;
    const crowd = { data, clips, renderer };
    const pool = createCrowdRowPool(1),
      drivers = createBusDrivers(pool);
    const eye = new Vector3(3, 4, 0);
    const render = (visit: BusDrivers) => {
      drivers.draw(visit, crowd, eye, { near: 0, mid: 0 }, CROWD_BUDGET.high, 0, false);
      parts = 0;
      drivers.list(crowd);
      pool.release();
    };
    const release = () => render(() => {});
    root.position.set(1, 3, -2);
    root.rotation.set(0.099, 1.36, -0.073);
    const inverse = Matrix.Invert(root.computeWorldMatrix(true));
    render(visit => visit(6, root, 'city', 0, 1));
    expect(parts).toBe(0);
    addMoves(clips, parseClips(await read('moves')));
    let worst = 0,
      leastTurn = 1;
    for (const id of [700000, 700001, 700002, 700003, 700004, 700005, 700006, 700007, 700031]) {
      const kind = id % 2 ? 'city' : 'intercity',
        { floor, length } = SHAPES[kind];
      const shape = PEOPLE_VARIANTS[driverKey(id, new Set()) >> 1]!.shape;
      const rig = rigOf(
        data,
        data.manifest.shapes.findIndex(m => m.key === shape),
      );
      const joint = (bone: number) => {
        const out: number[] = [];
        const i = bone * 8,
          k = bone * 3;
        rotate(rows, i, rig[k]!, rig[k + 1]!, rig[k + 2]!, out, 0);
        const point = Vector3.FromArray(out)
          .scale(rows[i + 7]!)
          .add(Vector3.FromArray(rows, i + 4));
        return Vector3.TransformCoordinates(point, inverse);
      };
      const rim = new Vector3(DRIVER_X_M, floor + RIM_ABOVE_FLOOR_M, -length / 2 + RIM_FROM_NOSE_M);
      const axis = new Vector3(0, Math.cos(COLUMN_ANGLE_RAD), Math.sin(COLUMN_ANGLE_RAD));
      let left: Vector3 | undefined;
      for (const steer of [-0.38, 0, 0.38]) {
        render(visit => visit(id, root, kind, steer, 0));
        expect(parts).toBeGreaterThan(0);
        expect(pool.free()).toBe(0);
        for (const arm of [BONE.hand_l, BONE.hand_r]) {
          const wrist = joint(arm);
          const palm = wrist.add(wrist.subtract(joint(arm - 1)).scale(0.24));
          const v = palm.subtract(rim);
          const offset = Vector3.Dot(v, axis);
          const radial = v.subtract(axis.scale(offset)).length();
          worst = Math.max(worst, Math.hypot(offset, radial - RIM_RADIUS_M));
          if (arm === BONE.hand_l) {
            if (left) leastTurn = Math.min(leastTurn, Vector3.Distance(left, palm));
            left = palm;
          }
        }
      }
      release();
      expect(parts).toBe(0);
      expect(pool.free()).toBe(1);
    }
    expect(worst).toBeLessThan(0.025);
    expect(leastTurn).toBeGreaterThan(0.055);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('both sides of a bus takeover meet at the tilted seat and leave the pavement poses alone', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine),
    mesh = new Mesh('bus', scene);
  try {
    const start = { x: 5.11, z: 1.946 };
    mesh.position.set(6, 1, 1);
    mesh.rotation.set(0.056, -0.76, -0.07);
    for (const kind of ['city', 'intercity'] as const) {
      const car: FleetCar = {
        mesh,
        kind: 'van',
        model: routeBusModel(kind),
        id: 13,
        paint: 0,
        yaw: mesh.rotation.y,
        x: 6,
        y: 1,
        z: 1,
      };
      const { x, y, z } = driverSeat(kind);
      const target = Vector3.TransformCoordinates(
        new Vector3(x, y, z),
        mesh.computeWorldMatrix(true),
      );
      for (const hipM of [0.82, 0.96, 1.05]) {
        const hip = { x: 0.35 * hipM, y: -0.32 * hipM, z: -0.12 * hipM, yaw: 0, hipM };
        const body = { placeIn: () => hip };
        for (const [action, inside, outside] of [
          ['carjack_npc', 0, 2.52],
          ['car_enter', 3.3, 1.43],
          ['carjack_player', 4.33, 2.65],
        ] as const) {
          expect(busEntry(car, body, start, action, outside)).toBeUndefined();
          const p = busEntry(car, body, start, action, inside)!;
          expect(p.share).toBe(1);
          const c = Math.cos(car.yaw),
            s = Math.sin(car.yaw);
          expect(p.x - hip.x * c - hip.z * s).toBeCloseTo(target.x, 4);
          expect(p.z + hip.x * s - hip.z * c).toBeCloseTo(target.z, 4);
          expect(p.y + hipM + hip.y).toBeCloseTo(target.y, 4);
        }
        expect(busEntry({ ...car, model: 'gazelle' }, body, start, 'car_enter', 3)).toBeUndefined();
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
