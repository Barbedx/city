import { expect, test } from 'bun:test';
import { createAftermath, playCarEntry } from '../../src/app/car-entry';
import type { Session } from '../../src/app/session';
import type { FleetCar } from '../../src/drive/car-fleet';
import { trafficDriverId } from '../../src/traffic/car-cabin';
import { doorOf } from '../../src/traffic/car-doors';

for (const model of ['police-corolla', 'police-duster', 'vaz2107']) {
  test(`G keeps the seated driver's identity and uniform in ${model} without a scripted arrest`, () => {
    const drivers: unknown[] = [];
    const session = {
      playerCamera: { body: { stop() {}, preload() {} }, borrow() {} },
      walker: { get: () => ({ x: 0, z: 0, yaw: 0 }) },
      look: { body: 'man' },
      pedestrians: {
        addDriver(...args: unknown[]) {
          drivers.push(args);
          return null;
        },
      },
    } as unknown as Session;
    const car = { model, kind: 'sedan', x: 2, z: 3, y: 0, yaw: 0 } as FleetCar;
    void playCarEntry(
      session,
      { car, door: doorOf(model)!, driver: 4, speed: 0 },
      createAftermath(),
    );
    expect(drivers).toEqual([
      [trafficDriverId(4), 2, 3, model === 'vaz2107' ? undefined : 'patrol'],
    ]);
  });
}
