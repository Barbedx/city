// Metres in vehicle space. Hinge stations and heights follow the centreline of
// each shell. Zero rear door length means a single row of side doors.
const profiles = {
  // bonnet z/y, boot z/y, rear door end, window top, belt, tailgate
  vaz2107: [-1.02, 1.01, 1.31, 0.97, 0.98, 1.38, 0.96],
  vaz2101: [-0.99, 0.91, 1.29, 0.88, 0.97, 1.26, 0.86],
  vaz2104: [-1.1, 1.08, 1.45, 1.58, 1.01, 1.49, 1.03, true],
  samara: [-0.81, 0.87, 1.02, 1.28, 0, 1.22, 0.83, true],
  tavria: [-0.75, 1.03, 1.04, 1.48, 0, 1.42, 0.99, true],
  nexia: [-0.97, 0.98, 1.52, 1.1, 1.21, 1.32, 0.96],
  octavia: [-1.09, 0.94, 0.96, 1.41, 1.14, 1.34, 0.94, true],
  bogdan: [null, null, null, null, 0, 2.15, 1.34],
  gazelle: [-1.82, 0.99, 1.87, 1.98, 0, 1.88, 1.11, true],
  jetta: [-0.99, 0.96, 1.68, 1.09, 1.35, 1.37, 0.96],
  inster: [-1.13, 1.04, 1.39, 1.56, 1.12, 1.48, 1.04, true],
  enyaq: [-1.14, 1.09, 1.44, 1.6, 1.35, 1.53, 1.09, true],
  jimny: [-0.73, 1.08, 1.53, 1.7, 0, 1.61, 1.1, true],
  microlino: [null, null, 0.56, 1.4, 0, 1.38, 0.91, true],
  smart: [-0.71, 0.95, 0.85, 1.54, 0, 1.46, 0.98, true],
  'octavia-combi': [-1, 0.99, 1.51, 1.46, 1.33, 1.39, 0.97, true],
  'passat-b3': [-1, 0.98, 1.59, 1.08, 1.31, 1.37, 0.97],
  'police-duster': [-0.91, 1.1, 1.47, 1.68, 1.31, 1.6, 1.12, true],
  'police-corolla': [-0.94, 0.96, 1.56, 1.07, 1.26, 1.4, 0.96],
};

export function layout(car) {
  const {
    id,
    cabin: { driverDoor: d },
    dimensionsM: { length },
    asset: { wheelsM },
  } = car;
  const [nose, top, tail, lid, end, roof, belt, hatch] = profiles[id];
  const half = length / 2,
    micro = id === 'microlino',
    van = id === 'gazelle';
  const w = micro ? 0.65 : d.side;
  const edge = half - (van ? 0.215 : id === 'nexia' ? 0.35 : id === 'jimny' ? 0.22 : 0.235);
  const parts = [];
  function part(key, pivot, axis, angle, planes) {
    parts.push({ key, pivot, axis, angle, planes });
  }
  if (micro) {
    part('front', [0.61, 0, -1.03], 'y', -1.18, [
      (x, y, z) => -z - 0.97 + 0.67 * Math.max(0, (y - 0.8) / 0.62),
      (x, y) => y - 0.32,
      (x, y) => roof - y,
      x => 0.61 - x,
      x => 0.61 + x,
    ]);
  } else
    for (const rear of end ? [false, true] : [false]) {
      for (const sign of [-1, 1]) {
        const left = sign < 0;
        const start = rear ? d.end : d.hinge,
          stop = rear ? end : van ? -0.58 : id === 'jimny' ? 0.55 : d.end;
        const axle = wheelsM.rear;
        const key = (rear ? 'rear' : 'front') + (left ? 'Left' : 'Right');
        // Stay outside the roof, leave the A pillar and follow the wheel arch.
        part(key, [sign * w, 0, start], 'y', sign * 1.13, [
          (x, y) => sign * x - w * 0.68,
          (x, y) => sign * x - w * 0.85 + 0.33 * (y - d.sill),
          (x, y) => y - d.sill,
          (x, y) => roof - y,
          (x, y, z) => z - start - (rear ? 0.026 : 0),
          (x, y, z) => stop - z - (end && !rear ? 0.026 : 0),
          ...(rear
            ? [
                (x, y, z) => stop - z - 0.44 * (y - belt),
                (x, y, z) =>
                  axle.z - z - axle.radius - 0.044 + Math.max(0, 1.65 * (y - axle.radius * 1.76)),
                (x, y, z) => axle.z - z + 1.1 * (y - axle.radius * 2 - 0.054),
              ]
            : [
                (x, y, z) =>
                  z -
                  start -
                  (d.rake * (y - belt - 0.055)) / (roof - belt - 0.055) +
                  Math.max(0, sign * x - w * 0.92) * 1.2,
              ]),
        ]);
      }
    }
  if (van) {
    // On the right, just behind the front passenger door and ahead of the rear wheel.
    const front = -0.55;
    const back = 0.63;
    const sill = 0.38;
    const header = 1.76;
    parts.push({
      key: 'slidingDoor',
      pivot: [w, 0, front],
      slide: [0.09, back - front - 0.06],
      planes: [
        x => x - 0.64,
        (x, y) => y - sill,
        (x, y) => header - y,
        (x, y, z) => z - front,
        (x, y, z) => back - z,
      ],
    });
  }
  const doors = parts.length;
  if (nose !== null) {
    part('hood', [0, top, nose], 'x', 1.04, [
      (x, y, z) => nose - z,
      (x, y, z) => z + edge,
      (x, y, z) => y - top + 0.09 - (z - nose) * 0.134,
      x => w * 0.724 - x,
      x => w * 0.724 + x,
    ]);
  }
  if (tail !== null) {
    const side = id === 'jimny',
      base = side ? 0.46 : micro ? 0.66 : hatch ? d.sill + 0.24 : lid - 0.45;
    const span = id === 'octavia' ? 0.49 : w * (micro ? 0.62 : hatch ? 0.765 : 0.657);
    const slope = side ? 0.085 : id === 'octavia' ? 1.51 : micro ? 0.5 : 0.32;
    part(
      'boot',
      side ? [span, 0, half - 0.25] : [0, lid, tail],
      side ? 'y' : 'x',
      side ? 1.35 : hatch ? -1.15 : -1.13,
      [
        (x, y, z) => z - tail,
        (x, y) => y - base,
        x => span - x,
        x => span + x,
        ...(hatch ? [(x, y, z) => z - tail - (lid - y) * slope] : []),
      ],
    );
  }
  return { parts, doors, w, edge, half, d, roof, belt, nose, top, tail, lid, hatch, micro };
}
