import { palm, fingertips } from './hand-contact';
import { entrySeat } from '../../src/app/bus-entry';
import type { FleetCar } from '../../src/drive/car-fleet';
import { doorOf } from '../../src/traffic/car-doors';
import { sceneYaw, SEATED_S } from '../../src/drive/car-entry';
import { carDriverSeat } from '../../src/traffic/car-cabin';
import { expect, test } from 'bun:test';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { DRIVER_X_M, SHAPES } from '../../src/bus/seats';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import { rotate } from '../../src/render/avatars/crowd-math';
import { createCrowdRig } from '../../src/render/avatars/crowd-pose';
import { ROW_FLOATS, type CrowdRenderer } from '../../src/render/avatars/crowd-renderer';
import { BONE } from '../../src/render/avatars/people-bones';
import { addMoves, parseClips } from '../../src/render/avatars/people-clips';
import { PLAYER_BODY_KEYS } from '../../src/render/avatars/player-wardrobe';
import { createWheelFigure } from '../../src/render/avatars/wheel-figure';
import {
  COLUMN_ANGLE_RAD,
  RIM_ABOVE_FLOOR_M,
  RIM_FROM_NOSE_M,
  RIM_RADIUS_M,
} from '../../src/render/bus-dashboard';
import { carDrivers } from '../../src/render/cars/car-drivers';
import {
  CAR_CABINS,
  COLUMN_TILT_RAD,
  RIM_M,
  WHEEL_BELOW_EYE_M,
  WHEEL_FORWARD_M,
  trafficDriverId,
} from '../../src/traffic/car-cabin';
import { CAR_FLOATS, DENT_OFFSET, LOOK_OFFSET, packLamps } from '../../src/traffic/car-instances';
import type { CarList } from '../../src/traffic/car-renderer';

const read = (file: string) =>
  Bun.file(import.meta.dir + '/../../public/people/' + file + '.bin').bytes();
test('the chosen player keeps both palms on the steering rim and looks over it', async () => {
  const clips = parseClips(await read('clips'));
  addMoves(clips, parseClips(await read('moves')));
  const rows = new Float32Array(ROW_FLOATS);
  let visible = false;
  const renderer = {
    rows,
    mesh: {
      isDisposed: () => false,
      setEnabled(on: boolean) {
        visible = on;
      },
    },
    uploadRows() {},
    shadows: { setRows() {} },
  } as unknown as CrowdRenderer;
  for (const body of PLAYER_BODY_KEYS) {
    const crowd = await parseCrowd(await read('player/' + body), MeshoptDecoder);
    const rest = rigOf(crowd, 0);
    const rig = createCrowdRig(rest, clips, body);
    const fingers = new Map(
      [BONE.hand_l, BONE.hand_r].map(hand => [hand, fingertips(crowd, rest, hand)]),
    );
    const changes: boolean[] = [];
    const driver = createWheelFigure(
      () => ({ renderer, rig }),
      () => 1.6 / 1.8,
      on => changes.push(on),
    );
    const joint = (bone: number) => {
      const out: number[] = [];
      const i = bone * 8,
        k = bone * 3;
      rotate(rows, i, rest[k]!, rest[k + 1]!, rest[k + 2]!, out, 0);
      return Vector3.FromArray(out)
        .scale(rows[i + 7]!)
        .add(Vector3.FromArray(rows, i + 4));
    };
    for (const kind of [CAR_CABINS.samara!, CAR_CABINS.bogdan!, 'city', 'intercity'] as const) {
      const bus = typeof kind === 'string';
      const rim = bus
        ? new Vector3(
            DRIVER_X_M,
            SHAPES[kind].floor + RIM_ABOVE_FLOOR_M,
            RIM_FROM_NOSE_M - SHAPES[kind].length / 2,
          )
        : new Vector3(-kind.x, kind.eye - WHEEL_BELOW_EYE_M, kind.z - WHEEL_FORWARD_M);
      const tilt = bus ? Math.PI / 2 - COLUMN_ANGLE_RAD : COLUMN_TILT_RAD;
      const axis = new Vector3(0, Math.sin(tilt), Math.cos(tilt));
      for (const steer of [-0.38, 0, 0.38]) {
        expect(driver.drive(kind, Matrix.Identity(), steer)).toBe(true);
        expect(visible).toBe(true);
        expect(joint(BONE.head).y - rim.y, body).toBeGreaterThan(0.16);
        for (const arm of [BONE.hand_l, BONE.hand_r]) {
          const tips = fingers.get(arm)!(rows);
          const around = tips.filter(p => Vector3.Dot(p.subtract(rim), axis) < -0.005);
          expect(around.length, body).toBeGreaterThan(tips.length * 0.8);
          const v = palm(rows, rest, arm).subtract(rim),
            offset = Vector3.Dot(v, axis);
          const radial = v.subtract(axis.scale(offset)).length();
          expect(Math.hypot(offset, radial - (bus ? RIM_RADIUS_M : RIM_M)), body).toBeLessThan(
            0.02,
          );
        }
      }
    }
    for (let frame = 0; frame < 4; frame++)
      expect(driver.drive('city', Matrix.Identity(), 0, true)).toBe(true);
    expect(changes).toEqual([true]);
    driver.hide();
    expect(changes).toEqual([true, false]);
    expect(visible).toBe(false);
  }
});
test('only active vehicles near the camera get a driver, and Low only shows the driver of the passenger ride', () => {
  const data = new Float32Array(CAR_FLOATS * 3);
  for (let i = 0; i < 3; i++) {
    const at = i * CAR_FLOATS;
    Matrix.Translation(0, 1, [0, 3, 60][i]!).copyToArray(data, at);
    data[at + DENT_OFFSET + 3] = i + 1;
    data[at + LOOK_OFFSET + 3] = packLamps(i !== 0, 1, -1);
    data[at + LOOK_OFFSET + 2] = 0.34;
  }
  const lists = new Set([{ data, count: 3, spec: { id: 'bogdan' } } as CarList]);
  const eye = new Vector3(0, 2, 0);
  let rider: Vector3 | null = null;
  const draw = (lean: boolean) => {
    const found: number[] = [];
    carDrivers(
      lists,
      new Set(),
      lean,
      () => rider,
    )(eye, (id, world, seat, steer) => {
      expect(seat).toBe(CAR_CABINS.bogdan!);
      expect(world.getTranslation().z).toBe(3);
      expect(steer).toBeCloseTo(0.34);
      found.push(id);
    });
    return found;
  };
  expect(draw(false)).toEqual([trafficDriverId(1)]);
  expect(draw(true)).toEqual([]);
  rider = new Vector3(0, 1, 3);
  expect(draw(true)).toEqual([trafficDriverId(1)]);
});

test('the cabin and the door scene agree on the seated hips for either door orientation', () => {
  for (const [model, cabin] of Object.entries(CAR_CABINS)) {
    const door = doorOf(model);
    if (!door) continue;
    const seat = carDriverSeat(cabin);
    const car = { x: 40, y: 8, z: 12, yaw: 0.78, model } as FleetCar;
    const hip = { x: 0.23, y: -0.39, z: -0.047, yaw: 0, hipM: 0.97 };
    const actor = { placeIn: () => hip };
    const base = { x: 0, z: 0 };
    const yaw = car.yaw + sceneYaw(door);
    for (const action of ['car_enter', 'carjack_player', 'carjack_npc'] as const) {
      const t = action === 'carjack_npc' ? 0 : SEATED_S[action];
      const start = entrySeat(car, door, actor, base, action, t)!;
      const x = start.x - hip.x * Math.cos(yaw) - hip.z * Math.sin(yaw);
      const z = start.z - hip.z * Math.cos(yaw) + hip.x * Math.sin(yaw);
      expect(x - car.x, model).toBeCloseTo(seat.x * Math.cos(car.yaw) + seat.z * Math.sin(car.yaw));
      expect(z - car.z, model).toBeCloseTo(seat.z * Math.cos(car.yaw) - seat.x * Math.sin(car.yaw));
      expect(start.y + hip.hipM + hip.y - car.y, model).toBeCloseTo(seat.y);
      expect(
        entrySeat(car, door, actor, base, action, action === 'carjack_npc' ? 3 : 1),
      ).toBeUndefined();
    }
  }
});
