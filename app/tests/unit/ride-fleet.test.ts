import { describe, expect, test } from 'bun:test';
import { animateRide, COAST_TURN, type RideView } from '../../src/app/ride-action';
import { rideContact } from '../../src/drive/ride-contact';
import { createCityCollision } from '../../src/drive/city-collision';
import { RIDE_KINDS, isMotor, hasPedals, type RideKind } from '../../src/drive/ride-spots';
import { stepRide, RIDE_SPECS } from '../../src/drive/ride-motion';
import { buildRide } from '../../src/render/rides/motors';
import { measureRide } from '../../src/car-studio/rides';
import { METRES_PER_TURN } from '../../src/render/ride-mesh';
import { RENTAL } from '../../src/game/economy';

function view(kind: RideKind): RideView {
  return { kind, clip: 'mount', timeS: 0, lean: 0, metres: 0, turns: COAST_TURN, steer: 0.12 };
}
for (const kind of RIDE_KINDS) {
  describe(kind, () => {
    test('accelerates, steers right at speed and brakes without instant reversal', () => {
      const state = { x: 0, z: 0, yaw: 0, speed: 0, steer: 0 };
      const step = (throttle: number, steer = 0) =>
        stepRide(kind, state, { throttle, steer, sprint: true }, 'asphalt', 0, 1 / 30);
      for (let i = 0; i < 240; i++) step(1);
      expect(state.speed).toBeCloseTo(RIDE_SPECS[kind].sprint);
      for (let i = 0; i < 15; i++) step(1, 1);
      expect(state.x).toBeGreaterThan(0);
      expect(state.yaw).toBeLessThan(-0.1);
      for (let i = 0; i < 150 && state.speed > 0; i++) step(-1);
      expect(state.speed).toBe(0);
      expect(RENTAL[kind].unlock).toBeGreaterThan(0);
    });
    if (hasPedals(kind))
      test('feet and crank advance together, then level when coasting', () => {
        const v = view(kind);
        animateRide(v, METRES_PER_TURN / 4, 6, 1, 1 / 30);
        expect(v.timeS).toBeCloseTo(0.5);
        expect(v.turns).toBeCloseTo(0.5);
        expect(v.lean).toBeLessThan(0);
        for (let i = 0; i < 40; i++) animateRide(v, 0.1, 3, 0, 1 / 30);
        expect(v.turns).toBeCloseTo(COAST_TURN);
        expect(v.timeS).toBeCloseTo(COAST_TURN);
      });
    if (isMotor(kind))
      test('fixed pegs, no pedal animation, the sidecar stays upright', () => {
        const v = view(kind);
        animateRide(v, 2.5, 8, 1, 0.1);
        expect(v.timeS).toBe(COAST_TURN);
        expect(v.lean === 0).toBe(kind === 'ural');
      });
    if (kind !== 'scooter' && kind !== 'bicycle')
      test('the shared studio rig has independent wheels and complete geometry', () => {
        const rig = buildRide(kind);
        expect(!!rig.wheel_side).toBe(kind === 'ural');
        expect(!!rig.crank).toBe(kind === 'ebike');
        expect(rig.wheel_r!.pivot.z - rig.wheel_f!.pivot.z).toBeCloseTo(RIDE_SPECS[kind].wheelbase);
        const { entry } = measureRide(kind, rig);
        expect(entry.dimensionsM.length).toBeGreaterThan(1.5);
        expect(entry.dimensionsM.width > 1).toBe(kind === 'ural');
        expect(entry.levels[0]!).toBeLessThan(22000);
        for (const { data } of Object.values(rig)) {
          expect(data.positions!.length).toBe(data.normals!.length);
          expect(Array.from(data.normals!).every(Number.isFinite)).toBeTrue();
          expect(Math.max(...data.indices!)).toBeLessThan(data.positions!.length / 3);
        }
      });
  });
}

test('the outboard sidecar catches an obstacle that a solo rider clears', () => {
  const city = createCityCollision({
    terrain: {
      x0: -10,
      z0: -10,
      n: 1,
      cell: 20,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    buildings: [[0.92, -1.8, 1.6, -1.8, 1.6, -1.2, 0.92, -1.2, 0, 2]],
  });
  const before = { x: 0, z: 0, yaw: 0 };
  const after = { ...before, z: -0.86, speed: 26, steer: 0 };
  expect(rideContact(city, 'jawa', before, after, 0).z).toBe(after.z);
  expect(rideContact(city, 'ural', before, after, 0).pushZ).toBeGreaterThan(0);
});
