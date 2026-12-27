import { expect, test } from 'bun:test';
import { realCarOf } from '../../src/drive/realistic';
import { tractionFor, onFlats } from '../../src/drive/traction';
import { createVehicleState, stepVehicle } from '../../src/drive/vehicle-dynamics';
import {
  flatCount,
  stripContact,
  serviceTyres,
  SERVICE_S,
  type Axles,
} from '../../src/police/spike-strip';
import { spikeSite, stripRelative } from '../../src/police/spike-site';
import { stripGeometry } from '../../src/render/police-strip';
import {
  CAR_TEXEL,
  MAX_CAR_MODELS,
  ROW_FLOATS,
  WHEEL_CODE,
} from '../../src/render/cars/car-format';
import { createCarRows, pushRow } from '../../src/render/cars/car-rows';
import { CAR_FLOATS } from '../../src/traffic/car-instances';

const road = [
  'primary',
  [
    [0, 0],
    [0, -220],
  ],
] as const;
const level = () => 3;
const car = { x: 1.55, y: 3, z: -22, yaw: 0 };
const strip = { x: 0, y: 3, z: 0, yaw: 0, grade: 0 };
const tyres: Axles = [
  { x: 0.81, z: -1.39, width: 0.19 },
  { x: 0.82, z: 1.33, width: 0.18 },
];

test('choose the lane of travel in either direction and leave an adjacent lane clear', () => {
  for (const yaw of [0, Math.PI]) {
    const at = { ...car, z: -110, x: yaw ? -1.35 : 1.35, yaw };
    const site = spikeSite([road], at, 20, level)!;
    expect(Math.sign(site.x)).toBe(Math.sign(at.x));
    expect(Math.abs(site.x)).toBeGreaterThan(1.5);
    expect(stripRelative(at, site).ahead).toBeGreaterThanOrEqual(69);
    expect(Math.abs(stripRelative(at, site).side)).toBeLessThan(0.5);
    expect(site.grade).toBe(0);
  }
});

test('reject footpaths, crossing roads, the verge, a missing escape lane and a steep cross slope', () => {
  expect(spikeSite([['footway', road[1]]], car, 20, level)).toBeNull();
  expect(spikeSite([road], { ...car, x: 6 }, 20, level)).toBeNull();
  expect(spikeSite([road], car, 20, x => (x < 0 ? null : 3))).toBeNull();
  expect(spikeSite([road], car, 20, x => 3 + x * 0.3)).toBeNull();
  const crossing = (z: number) =>
    [
      'secondary',
      [
        [-40, z],
        [40, z],
      ],
    ] as const;
  expect(spikeSite([road, crossing(-92), crossing(-109)], car, 20, level)).toBeNull();
  const further = spikeSite([road, crossing(-92)], car, 20, level)!;
  expect(further.z).toBe(-109);
});

test('wheels strike one axle at a time, even across a single fast frame', () => {
  const hit = (start: number, end: number, x = 0) =>
    stripContact(strip, { ...car, x, z: start }, { ...car, x, z: end }, tyres);
  expect(hit(4, 0.3)).toBe(3);
  expect(hit(0.3, -3)).toBe(12);
  expect(hit(4, -4)).toBe(15);
  expect(hit(-4, 4)).toBe(15);
  expect(hit(4, -4, 1.68)).toBe(
    (1 << (WHEEL_CODE.frontLeft - 1)) | (1 << (WHEEL_CODE.rearLeft - 1)),
  );
  expect(hit(4, -4, -1.68)).toBe(
    (1 << (WHEEL_CODE.frontRight - 1)) | (1 << (WHEEL_CODE.rearRight - 1)),
  );
  expect(hit(4, -4, 2.52)).toBe(0);
  expect(hit(17, -4)).toBe(0);
  expect(flatCount(hit(4, -4, 1.68))).toBe(2);
});

test('a rotated strip follows the road and cannot catch tyres on a bridge above it', () => {
  for (const yaw of [0.82, 1.57, -1.24, 2.93]) {
    const s = { ...strip, yaw, x: 72, z: -140, grade: 0.035 };
    const at = (d: number, y: number) => ({
      x: s.x + Math.sin(yaw) * d,
      z: s.z + Math.cos(yaw) * d,
      y,
      yaw,
    });
    expect(stripContact(s, at(3, 3), at(-3, 3), tyres)).toBe(15);
    expect(stripContact(s, at(3, 9), at(-3, 9), tyres)).toBe(0);
  }
});

test('only a continuous stop repairs a damaged car', () => {
  const current = { mask: 3, stopped: 0 },
    other = { mask: 5, stopped: 0 };
  expect(serviceTyres(current, 0, SERVICE_S - 0.5)).toBe(false);
  expect(serviceTyres(current, -0.6, 1)).toBe(false);
  expect(current.stopped).toBe(0);
  expect(serviceTyres(current, 0, SERVICE_S)).toBe(true);
  expect(current.mask).toBe(0);
  expect(other.mask).toBe(5);
  expect(serviceTyres(current, 0, SERVICE_S)).toBe(false);
});

test('punctures slow the car progressively on arcade and real physics, including wet roads', () => {
  for (const real of [null, realCarOf('jetta', 'sedan')]) {
    function run(count: number, wet: number) {
      const state = createVehicleState();
      state.speed = 22;
      for (let i = 0; i < 240; i++) {
        const traction = tractionFor('asphalt', wet);
        onFlats(traction, count);
        stepVehicle(
          state,
          {
            throttle: 1,
            boost: false,
            handbrake: false,
            steer: 0,
            traction,
            ...(real && { real }),
          },
          1 / 120,
        );
        if (i === 0) expect(state.speed).toBeGreaterThan(21);
      }
      return state.speed;
    }
    for (const rain of [0, 1]) {
      expect(run(1, rain)).toBeLessThan(run(0, rain));
      expect(run(4, rain)).toBeLessThan(run(1, rain));
      expect(run(4, rain)).toBeGreaterThan(0);
    }
  }
});

test('the highest detail slot and each tyre mask round-trip in the existing row', () => {
  const rows = createCarRows(),
    section = rows.sections.solid;
  const car = new Float32Array(CAR_FLOATS);
  const model = MAX_CAR_MODELS - 1;
  for (let mask = 0; mask <= 15; mask++) {
    const index = pushRow(rows, section, car, 0, null, [0, 0, 0], {
      model,
      driver: true,
      note: 1,
      sx: 1,
      sy: 1,
      sz: 1,
      flatTyres: mask,
    });
    const read = rows.data[(section.first + index) * ROW_FLOATS + CAR_TEXEL.who * 4 + 2]!;
    expect(Math.trunc(read)).toBe(model);
    expect((read - model) * 16).toBe(mask);
  }
});

test('the road kit stays below two thousand triangles with finite positions and normals', () => {
  const { bed, lights } = stripGeometry();
  expect((bed.indices!.length + lights.indices!.length) / 3).toBeLessThan(2000);
  for (const part of [bed, lights]) {
    expect(part.positions!.every(Number.isFinite)).toBe(true);
    expect(part.normals!.every(Number.isFinite)).toBe(true);
  }
});
