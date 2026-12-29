// The realistic car at and past the limit of its tyres: what a driver feels in each ground,
// the handbrake, the way out of a slide, and the same drive at any frame rate.
import { describe, expect, test } from 'bun:test';
import { CAR_SPECS } from '../../src/drive/car-specs';
import { frontWheelAngle } from '../../src/drive/hero/hero-car';
import { realCarOf } from '../../src/drive/realistic';
import { tractionFor, type Traction } from '../../src/drive/traction';
import { tyreCurve } from '../../src/drive/tyre-dynamics';
import {
  bodyAngle,
  createVehicleState,
  slipAngle,
  stepVehicle,
  travelSpeed,
  worldVelocity,
  type VehicleInput,
  type VehicleState,
} from '../../src/drive/vehicle-dynamics';

type Keys = Partial<Pick<VehicleInput, 'throttle' | 'steer' | 'handbrake'>>;
const G = 9.81;
const deg = (rad: number): number => (rad * 180) / Math.PI;
const WET = tractionFor('asphalt', 1);
const SNOW = tractionFor('asphalt', 0, false, 'snow');
const ICE = tractionFor('asphalt', 0, false, 'ice');
const CARS = ['octavia', 'vaz2107', 'enyaq'] as const;

interface Run {
  state: VehicleState;
  x: number;
  z: number;
  /** Largest body angle, rad. */
  widest: number;
  /** Mean sideways pull of the last call along the path, m/s². */
  pull: number;
}

const start = (kmh = 0): Run => ({
  state: Object.assign(createVehicleState(), { speed: kmh / 3.6 }),
  x: 0,
  z: 0,
  widest: 0,
  pull: 0,
});

/** Drives like `drive.ts`: frames split into substeps of at most 1/120 s. */
function drive(
  run: Run,
  model: string,
  seconds: number,
  keys: Keys,
  traction?: Traction,
  fps = 60,
): Run {
  const input: VehicleInput = {
    throttle: 0,
    steer: 0,
    boost: false,
    handbrake: false,
    real: realCarOf(model, 'sedan'),
    ...(traction ? { traction } : {}),
    ...keys,
  };
  const parts = Math.ceil(120 / fps);
  const dt = 1 / fps / parts;
  const v = { x: 0, z: 0 };
  worldVelocity(run.state, v);
  let heading = Math.atan2(v.x, v.z);
  let bent = 0;
  let metres = 0;
  for (let i = 0; i < Math.round(seconds * fps) * parts; i++) {
    stepVehicle(run.state, input, dt);
    worldVelocity(run.state, v);
    run.x += v.x * dt;
    run.z += v.z * dt;
    const next = Math.atan2(v.x, v.z);
    bent += Math.abs(Math.atan2(Math.sin(next - heading), Math.cos(next - heading)));
    metres += travelSpeed(run.state) * dt;
    heading = next;
    run.widest = Math.max(run.widest, Math.abs(slipAngle(run.state)));
  }
  run.pull = (bent / seconds) * (metres / seconds);
  return run;
}

/** Into a turn on the handbrake. */
const swing = (model: string, kmh: number, traction?: Traction, seconds = 0.6, fps = 60): Run => {
  const run = drive(start(kmh), model, 0.2, { steer: 1 }, traction, fps);
  return drive(run, model, seconds, { steer: 1, handbrake: true }, traction, fps);
};

describe('grip', () => {
  test('a tyre holds the most at its peak and keeps most of it when it slides', () => {
    expect(tyreCurve(1)).toBeCloseTo(1, 6);
    expect(tyreCurve(0.5)).toBeGreaterThan(0.75);
    expect(tyreCurve(10)).toBeGreaterThan(0.8);
    expect(tyreCurve(10)).toBeLessThan(0.95);
    expect(tyreCurve(-1)).toBeCloseTo(-1, 6);
  });

  test('a held key settles near the grip of the car on the open road, town gives more', () => {
    for (const model of CARS) {
      const { grip } = CAR_SPECS[model]!;
      const pull = (kmh: number): number => {
        const run = drive(start(kmh), model, 0.8, { steer: 1, throttle: 0.4 });
        return drive(run, model, 0.4, { steer: 1, throttle: 0.4 }).pull / G / grip;
      };
      expect(pull(140), model).toBeGreaterThan(0.7);
      expect(pull(140), model).toBeLessThan(1.05);
      expect(pull(40), model).toBeGreaterThan(1.1);
      expect(pull(40), model).toBeLessThan(1.6);
    }
  });

  test('rain and snow take the grip, not the wheel', () => {
    const pulls = [undefined, WET, SNOW, ICE].map(ground => {
      const run = drive(start(60), 'octavia', 1.2, { steer: 1 }, ground);
      return drive(run, 'octavia', 0.8, { steer: 1 }, ground).pull;
    }) as [number, number, number, number];
    expect(pulls[1]).toBeLessThan(0.8 * pulls[0]);
    expect(pulls[2]).toBeLessThan(pulls[1]);
    expect(pulls[3]).toBeLessThan(0.6 * pulls[2]);
  });

  test('too fast into a turn the nose runs wide and says so', () => {
    const calm = drive(start(40), 'octavia', 0.25, { steer: 1 });
    const pushed = drive(start(90), 'octavia', 1, { steer: 1, throttle: 1 });
    expect(calm.state.plough).toBe(0);
    expect(pushed.state.plough).toBeGreaterThan(0.1);
  });
});

describe('everyday driving', () => {
  /** Metres run ahead from the press of the key to a right angle; the brake is only a tap. */
  const entry = (model: string, kmh: number, keys: Keys, ground?: Traction): number => {
    const run = start(kmh);
    for (let i = 0; i < 360 && run.state.yaw > -Math.PI / 2; i++)
      drive(
        run,
        model,
        1 / 60,
        { steer: 1, ...(i < 30 || keys.throttle !== -1 ? keys : {}) },
        ground,
      );
    return run.state.yaw > -Math.PI / 2 ? Infinity : -run.z;
  };

  test('a held key takes a town crossing, in winter too, even on the gas', () => {
    for (const model of CARS) {
      expect(entry(model, 30, {}), model).toBeLessThan(8);
      expect(entry(model, 30, {}, SNOW), model).toBeLessThan(9);
      expect(entry(model, 30, { throttle: 1 }, SNOW), model).toBeLessThan(11);
      expect(entry(model, 40, { throttle: -1 }, SNOW), model).toBeLessThan(11);
    }
  });

  test('lifting and braking help the nose into the turn', () => {
    for (const model of CARS)
      for (const ground of [undefined, WET, SNOW]) {
        const [gas, lift, brake] = [1, 0, -1].map(throttle =>
          entry(model, 50, { throttle }, ground),
        ) as [number, number, number];
        expect(lift, model).toBeLessThan(gas);
        expect(brake, model).toBeLessThan(lift);
      }
  });

  test('every factor of the ground reaches the car', () => {
    const plain = { ...tractionFor('asphalt', 0) };
    const pace = (kmh: number, seconds: number, keys: Keys, change: Partial<Traction>): number =>
      travelSpeed(drive(start(kmh), 'octavia', seconds, keys, { ...plain, ...change }).state);
    const gas = { throttle: 1 };
    expect(pace(0, 4, gas, { accel: 0.5 })).toBeLessThan(0.75 * pace(0, 4, gas, {}));
    expect(pace(0, 60, gas, { top: 0.5 })).toBeLessThan(0.55 * pace(0, 60, gas, {}));
    expect(pace(80, 1, { throttle: -1 }, { brake: 0.5 })).toBeGreaterThan(
      1.2 * pace(80, 1, { throttle: -1 }, {}),
    );
    expect(pace(80, 2, {}, { drag: 0.3 })).toBeLessThan(0.7 * pace(80, 2, {}, {}));
    expect(entry('octavia', 50, {}, { ...plain, grip: 0.5 })).toBeGreaterThan(
      1.3 * entry('octavia', 50, {}, plain),
    );
  });

  test('the nose answers the wheel like a real front-driven car at every speed', () => {
    // Turning, °/s, for each degree of the front wheels, measured in ordinary driving.
    const measured = [
      [15, 1.6],
      [25, 2.5],
      [35, 3.3],
      [45, 4],
      [55, 4.4],
      [65, 4.7],
      [75, 4.9],
      [110, 5],
      [140, 5],
    ] as const;
    const { lock } = realCarOf('octavia', 'sedan');
    for (const [kmh, gain] of measured) {
      const run = start(kmh);
      const steer = 0.12 * Math.min(1, 20 / kmh);
      for (let i = 0; i < 180; i++) {
        run.state.speed = kmh / 3.6;
        drive(run, 'octavia', 1 / 60, { steer });
      }
      const got = Math.abs(run.state.yawRate) / (run.state.steer * lock);
      expect(Math.abs(got / gain - 1), `${kmh} km/h`).toBeLessThan(0.13);
    }
  });

  test('a tap of a key nudges the car at any speed', () => {
    for (const model of CARS)
      for (const kmh of [30, 60, 90, 130]) {
        const run = drive(start(kmh), model, 0.1, { steer: 1, throttle: 0.3 });
        drive(run, model, 1.5, { throttle: 0.3 });
        const turned = -deg(run.state.yaw);
        expect(turned, `${model} ${kmh}`).toBeGreaterThan(0.3);
        expect(turned, `${model} ${kmh}`).toBeLessThan(5);
        expect(Math.abs(run.state.yawRate), `${model} ${kmh}`).toBeLessThan(0.02);
      }
  });

  test('full gas on a straight snowy road stays straight', () => {
    for (const model of CARS) {
      const run = drive(start(10), model, 0.1, { throttle: 1, steer: 1 }, SNOW);
      drive(run, model, 6, { throttle: 1 }, SNOW);
      expect(deg(run.widest), model).toBeLessThan(8);
      expect(Math.abs(deg(run.state.yaw)), model).toBeLessThan(8);
    }
  });

  test('the brake in a turn slows the car without spinning it', () => {
    for (const model of CARS)
      for (const ground of [undefined, WET, SNOW]) {
        const run = drive(start(70), model, 0.8, { steer: 1 }, ground);
        run.widest = 0;
        while (run.state.speed > 6) drive(run, model, 1 / 60, { steer: 1, throttle: -1 }, ground);
        expect(deg(run.widest), model).toBeLessThan(20);
      }
  });

  test('a standing car does not tremble, whatever the driver does with the wheel', () => {
    const run = start();
    for (let i = 0; i < 20; i++) drive(run, 'octavia', 0.1, { steer: i % 2 ? 1 : -1 }, ICE);
    expect(Math.abs(run.x) + Math.abs(run.z) + Math.abs(run.state.yaw)).toBe(0);
  });
});

test("the season's tyres help the realistic car in a turn and nothing else", () => {
  for (const ground of [WET, SNOW]) {
    const bare = { ...ground, corner: 1 };
    const ends = (seconds: number, kmh: number, input: VehicleInput) =>
      [ground, bare].map(traction => {
        const state = start(kmh).state;
        for (let i = 0; i < seconds * 120; i++) stepVehicle(state, { ...input, traction }, 1 / 120);
        return state;
      }) as [VehicleState, VehicleState];
    const keys = { throttle: 1, steer: 0, boost: false, handbrake: false };
    for (const model of [...CARS, 'jetta']) {
      const real = realCarOf(model, 'sedan');
      const [launched, plain] = ends(5, 0, { ...keys, real });
      expect(launched.speed, model).toBe(plain.speed);
      const [turned, wide] = ends(1, 50, { ...keys, throttle: 0, steer: 1, real });
      expect(Math.abs(turned.yaw), model).toBeGreaterThan(1.15 * Math.abs(wide.yaw));
    }
    const [arcade, same] = ends(1, 50, { ...keys, steer: 1 });
    expect(arcade).toEqual(same);
  }
  expect([WET.grip, SNOW.grip]).toEqual([0.55, 0.45]);
  expect(WET.grip * WET.corner).toBeCloseTo(0.75, 9);
  expect(SNOW.grip * SNOW.corner).toBeCloseTo(0.7, 9);
});

test('the drawn front wheels follow a slide ahead and the steering in a slide backwards', () => {
  const motion = { travel: 8, slide: 1, slipAngle: -0.4, steer: 1 };
  expect(frontWheelAngle({ ...motion, forward: 7 })).toBeCloseTo(0.4, 9);
  expect(frontWheelAngle({ ...motion, forward: -5 })).toBeCloseTo(-0.5, 9);
  expect(frontWheelAngle({ ...motion, forward: -5, slide: 0 })).toBeCloseTo(-0.5, 9);
});

describe('the slide', () => {
  test('the handbrake throws the tail out on every ground', () => {
    for (const model of CARS)
      for (const ground of [undefined, WET, SNOW]) {
        const run = swing(model, 60, ground, 0.8);
        expect(deg(run.widest), model).toBeGreaterThan(18);
        expect(run.state.slide, model).toBeGreaterThan(0.8);
        // Turning right the car travels to the left of its nose.
        expect(slipAngle(run.state), model).toBeLessThan(0);
      }
  });

  test('released keys catch the slide', () => {
    for (const model of CARS)
      for (const ground of [undefined, WET, SNOW]) {
        const run = drive(swing(model, 60, ground), model, 2.6, {}, ground);
        expect(run.state.slide, model).toBe(0);
        expect(deg(Math.abs(slipAngle(run.state))), model).toBeLessThan(5);
        expect(travelSpeed(run.state), model).toBeGreaterThan(4);
      }
  });

  test('steering against the slide ends the turning sooner than waiting', () => {
    for (const model of CARS) {
      const turned = (steer: number): number =>
        -drive(swing(model, 60), model, 0.7, { steer }).state.yaw;
      expect(turned(-1), model).toBeLessThan(turned(0));
    }
  });

  test('a long pull of the handbrake turns the car round', () => {
    const run = swing('octavia', 60, undefined, 1.4);
    drive(run, 'octavia', 1, { handbrake: true });
    expect(-deg(run.state.yaw)).toBeGreaterThan(120);
  });

  test('gas holds a rear-driven car sideways on snow, a front-driven one pulls straight', () => {
    const after = (model: string): number => {
      const run = drive(swing(model, 70, SNOW), model, 1.5, { steer: 1, throttle: 1 }, SNOW);
      return deg(Math.abs(slipAngle(run.state)));
    };
    expect(after('enyaq')).toBeGreaterThan(after('octavia') + 3);
  });

  test('the handbrake stops the car and holds it', () => {
    const run = drive(start(40), 'octavia', 6, { handbrake: true, steer: 0.5 });
    expect(travelSpeed(run.state)).toBeLessThan(0.01);
  });
});

describe('gas on the floor on a slick road', () => {
  const REAR = ['vaz2107', 'enyaq'] as const;
  /** Body angle in a turn to the right, positive with the tail outside, deg. */
  const tailOut = (run: Run): number => -deg(slipAngle(run.state));
  /** Drives and returns the smallest and the largest angle on the way. */
  const angles = (run: Run, model: string, seconds: number, keys: () => Keys, road: Traction) => {
    let least = 180;
    let most = -180;
    for (let i = 0; i < seconds * 60; i++) {
      const angle = tailOut(drive(run, model, 1 / 60, keys(), road));
      least = Math.min(least, angle);
      most = Math.max(most, angle);
    }
    return { least, most };
  };
  const FLOORED = { throttle: 1, steer: 1 };

  test('breaks the tail loose, on snow no less than in the rain, and never spins', () => {
    for (const model of REAR)
      for (const kmh of [30, 50, 70]) {
        const rain = angles(start(kmh), model, 6, () => FLOORED, WET).most;
        const snow = angles(start(kmh), model, 6, () => FLOORED, SNOW).most;
        expect(rain).toBeGreaterThan(kmh === 30 ? 6 : 14);
        expect(snow).toBeGreaterThan(rain - 0.5);
        expect(snow).toBeLessThan(25);
      }
  });

  test('is held with the wheel and the gas', () => {
    for (const model of REAR)
      for (const road of [WET, SNOW]) {
        const run = drive(start(60), model, 2.4, FLOORED, road);
        // A driver who sees the tail 0.15 s late: against it, let go, into the turn again.
        const seen: number[] = Array(9).fill(tailOut(run));
        const hands = (): Keys => {
          seen.push(tailOut(run));
          const angle = seen.shift()!;
          return { throttle: 1, steer: angle > 18 ? -1 : angle > 14 ? 0 : 1 };
        };
        const held = angles(run, model, 5, hands, road);
        expect(held.least, model).toBeGreaterThan(5);
        expect(held.most, model).toBeLessThan(20);
      }
  });

  test('ends when the gas is released', () => {
    for (const model of REAR)
      for (const road of [WET, SNOW]) {
        const run = drive(start(50), model, 2, FLOORED, road);
        expect(tailOut(run)).toBeGreaterThan(10);
        drive(run, model, 0.8, {}, road);
        expect(Math.abs(tailOut(run))).toBeLessThan(4);
        expect(run.state.spin).toBe(0);
      }
  });

  test('takes an ordinary bend on a held W without coming round', () => {
    for (const model of REAR)
      for (const road of [WET, SNOW])
        for (const kmh of [30, 50]) {
          const run = start(kmh);
          for (let i = 0; i < 300 && -deg(run.state.yaw) < 70; i++)
            drive(run, model, 1 / 60, FLOORED, road);
          // The key is up, the gas stays: the car leaves the bend the way it points.
          drive(run, model, 2.5, { throttle: 1 }, road);
          expect(-deg(run.state.yaw)).toBeGreaterThan(60);
          expect(-deg(run.state.yaw)).toBeLessThan(90);
          expect(Math.abs(tailOut(run))).toBeLessThan(2);
          // A short tap stays a lane change.
          const tap = drive(start(kmh), model, 0.4, FLOORED, road);
          expect(angles(tap, model, 2, () => ({ throttle: 1 }), road).most).toBeLessThan(3);
        }
  });

  test('needs all of it: rear drive, a slick road, the whole gas and a turn', () => {
    const spun = (model: string, keys: Keys, road?: Traction): number => {
      const run = start(50);
      let most = 0;
      for (let i = 0; i < 180; i++) {
        drive(run, model, 1 / 60, keys, road);
        most = Math.max(most, run.state.spin);
      }
      return most;
    };
    expect(spun('vaz2107', FLOORED, SNOW)).toBe(1);
    expect(spun('octavia', FLOORED, SNOW)).toBe(0);
    expect(spun('vaz2107', FLOORED)).toBe(0);
    for (const road of [WET, SNOW])
      for (const keys of [{ throttle: 0.9, steer: 1 }, { steer: 1 }, { throttle: 1 }])
        expect(spun('vaz2107', keys, road)).toBe(0);
  });
});

describe('off the easy road', () => {
  test('soft ground slows the car without turning it round', () => {
    for (const model of CARS)
      for (const kind of ['grass', 'field'] as const)
        for (const throttle of [0, 1]) {
          const run = drive(start(110), model, 0.15, { steer: 1, throttle });
          drive(run, model, 3, { throttle }, tractionFor(kind, 0));
          expect(deg(run.widest), `${model} ${kind}`).toBeLessThan(6);
          expect(Math.abs(deg(run.state.yaw)), `${model} ${kind}`).toBeLessThan(8);
        }
  });

  test('S after a spin is the brake first and the reverse gear once the car stands', () => {
    for (const model of CARS) {
      const run = swing(model, 80, undefined, 1.2);
      let stopped = 0;
      for (let t = 0; t < 4 && !stopped; t += 1 / 60) {
        drive(run, model, 1 / 60, { steer: 1, throttle: -1 });
        if (travelSpeed(run.state) < 0.5) stopped = t;
      }
      expect(stopped, model).toBeGreaterThan(0);
      drive(run, model, 1.5, { throttle: -1 });
      expect(run.state.speed, model).toBeLessThan(-3);

      const back = start(-65);
      drive(back, model, 2, { throttle: -1 });
      expect(back.state.speed, model).toBeGreaterThan(-9);
    }
  });

  test('reversing at full lock turns tightly and never slides', () => {
    for (const model of CARS)
      for (const ground of [undefined, WET, SNOW]) {
        const run = drive(start(), model, 6, { steer: 1, throttle: -1 }, ground);
        expect(run.state.slide, model).toBe(0);
        expect(Math.abs(deg(run.state.yaw)), model).toBeGreaterThan(ground ? 90 : 250);
      }
  });

  test('the angle of the body has no jump in a spin', () => {
    const run = swing('octavia', 65, undefined, 0.2);
    let last = bodyAngle(run.state) * run.state.slide;
    for (let i = 0; i < 180; i++) {
      drive(run, 'octavia', 1 / 120, { steer: 1, handbrake: true }, undefined, 120);
      if (travelSpeed(run.state) < 2) break;
      const next = bodyAngle(run.state) * run.state.slide;
      expect(Math.abs(next - last)).toBeLessThan(0.15);
      last = next;
    }
  });
});

test('30, 60 and 144 frames per second drive the same slide', () => {
  for (const ground of [undefined, SNOW]) {
    const ends = [30, 60, 144].map(fps => {
      const run = swing('vaz2107', 60, ground, 0.6, fps);
      drive(run, 'vaz2107', 1, { throttle: 1, steer: 1 }, ground, fps);
      return drive(run, 'vaz2107', 1.5, { throttle: 1 }, ground, fps);
    }) as [Run, Run, Run];
    for (const run of [ends[0], ends[2]]) {
      expect(Math.hypot(run.x - ends[1].x, run.z - ends[1].z)).toBeLessThan(0.6);
      expect(Math.abs(run.state.yaw - ends[1].state.yaw)).toBeLessThan(0.04);
    }
  }
});
