// The occupied row alone carries live readings. All other cars keep their
// gauges at rest, including parked vehicles seen through their glass.
import { engineHz, engineLoad } from '../../drive/engine-speed';
import { isElectric } from '../../drive/handling';
import { realCarOf } from '../../drive/realistic';
import type { CarKind } from '../../traffic/car-model';
import type { RowExtra } from './car-rows';
import { DIAL_MAX_RPM } from './cabin-instruments';

/** Two combustion pulses per turn of a four-cylinder four-stroke. */
const RPM_PER_HZ = 30;

export function setDials(
  row: RowExtra,
  model: string,
  kind: CarKind,
  reading: { speed?: number; throttle?: number },
) {
  const speed = reading.speed ?? 0;
  const load =
    reading.throttle === undefined
      ? Math.abs(speed) < 0.1
        ? 0
        : 0.3
      : engineLoad(speed, reading.throttle);
  row.speedKmh = speed * 3.6;
  row.dial = isElectric(model)
    ? Math.min(1, load)
    : (engineHz(speed, realCarOf(model, kind).mass, load) * RPM_PER_HZ) / DIAL_MAX_RPM;
}
