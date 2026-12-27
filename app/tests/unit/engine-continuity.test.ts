import { expect, test } from 'bun:test';
import { electricNote } from '../../src/audio/ev-hum';
import { createMotorSound } from '../../src/audio/street';
import { engineHz } from '../../src/drive/engine-speed';
import type { Voice } from '../../src/audio/synth';

// AudioParam starts at 440 Hz for an oscillator. Record values at start separately
// from later target values to catch the chirp that an eased first pitch can produce.
function bench() {
  const starts: { hz: number; stopAt: number }[] = [];
  const log: string[] = [];
  const freqTargets: number[][] = [];
  let clock = 0;
  const param = (value = 0, next: number[] = []) => ({
    value,
    setTargetAtTime(v: number) {
      next.push(v);
    },
    cancelScheduledValues() {},
  });
  const node = () => ({
    gain: param(),
    pan: param(),
    frequency: param(),
    Q: param(),
    connect: (to: unknown) => to,
    start() {},
    stop() {},
  });
  const ctx = {
    get currentTime() {
      return clock;
    },
    createOscillator: () => {
      const note = { hz: 0, stopAt: 0 };
      const targets: number[] = [];
      freqTargets.push(targets);
      return {
        ...node(),
        frequency: param(440, targets),
        start() {
          note.hz = this.frequency.value;
          starts.push(note);
        },
        stop(t: number) {
          note.stopAt = t;
        },
      };
    },
    createBufferSource: node,
    createBiquadFilter: node,
    createGain: node,
    createStereoPanner: node,
  } as unknown as AudioContext;
  const audio = {
    muted: false,
    volume: 1,
    play: ({ sound }: { sound: string }, render?: (v: Voice) => void) => {
      log.push(sound);
      render?.({
        ctx,
        out: node() as unknown as AudioNode,
        noise: { duration: 1 } as AudioBuffer,
        t: clock,
      });
      return true;
    },
  };
  const motor = createMotorSound(audio);
  const step = (speed: number, model = 'hero/cybertruck', throttle = 0.2, electric = true) => {
    clock += 0.1;
    motor(0.1, speed, throttle, 1300, electric, model);
  };
  return { starts, log, freqTargets, step, audio, pause: (seconds: number) => (clock += seconds) };
}

test('electric traction starts once, follows the wheels across shifts and expires after a pause', () => {
  const rig = bench();
  rig.step(0);
  expect(rig.log).toEqual([]);
  for (let i = 0; i < 60; i++) rig.step(8 + i / 20);
  expect(rig.log).toEqual(['ev-hum', 'car-tyres']);
  expect(rig.starts.length).toBeGreaterThan(0);
  expect(rig.starts.length).toBeLessThanOrEqual(3);
  const target = rig.freqTargets[0]!;
  expect(target.length).toBeGreaterThan(40);
  expect(target.every((f, i) => i === 0 || f > target[i - 1]!)).toBe(true);
  for (const note of rig.starts) {
    expect(note.stopAt).toBeGreaterThan(6.1);
    expect(note.stopAt).toBeLessThan(6.6);
  }
  rig.pause(1);
  rig.step(4);
  expect(rig.log.filter(s => s === 'ev-hum')).toHaveLength(2);
});

test('both names for the electric pickup use the same low pitch and a new vehicle gets its own voice', () => {
  const first = (model: string) => {
    const rig = bench();
    rig.step(10, model);
    return rig.starts[0]?.hz;
  };
  expect(first('hero/cybertruck')).toBeCloseTo(first('cybertruck')!, 5);
  expect(first('hero/cybertruck')).toBeLessThan(first('enyaq')!);
  expect(first('smart')).toBeLessThan(first('microlino')!);
  const rig = bench();
  rig.step(10, 'smart');
  rig.step(10, 'inster');
  expect(rig.log.filter(s => s === 'ev-hum')).toHaveLength(2);
});

test('idle combustion starts on the actual pulse, including every fallback harmonic', () => {
  const rig = bench();
  rig.step(0, 'tavria', 0, false);
  const idle = engineHz(0, 1300, 0) * 1.15;
  expect(rig.starts).toHaveLength(4);
  [1, 3, 5, 7].forEach((n, i) => expect(rig.starts[i]!.hz).toBeCloseTo(n * idle, 9));
  expect(rig.log).toEqual(['car-engine']);
});

test('muted, zero-volume and stationary EVs allocate no motor or tyre voice', () => {
  const rig = bench();
  rig.audio.muted = true;
  rig.step(9);
  rig.audio.muted = false;
  rig.audio.volume = 0;
  rig.step(-6);
  rig.audio.volume = 1;
  rig.step(0);
  expect(rig.log).toEqual([]);
  rig.step(-6);
  expect(rig.log).toEqual(['ev-hum', 'car-tyres']);
});

test('pull, coasting, reverse and regenerative braking change the motor without shifting its pitch', () => {
  const pull = electricNote('smart', 6, 1)!;
  const coast = electricNote('smart', 6, 0)!;
  const reverse = electricNote('smart', -6, -1)!;
  const brake = electricNote('smart', 6, -1)!;
  expect(electricNote('smart', 0, 1)).toBeUndefined();
  expect(pull.hz).toBe(coast.hz);
  expect(reverse.hz).toBe(pull.hz);
  expect(brake.hz).toBe(pull.hz);
  expect(reverse.level).toBeGreaterThan(pull.level);
  expect(coast.level).toBeLessThan(pull.level);
  expect(brake.carrierGain).toBeGreaterThan(pull.carrierGain);
  expect(brake.gearGain).toBeLessThan(coast.gearGain);
});
