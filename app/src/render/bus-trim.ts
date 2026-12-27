// Fixed metalwork. All of it joins the body and uses its paint and light pass.
import type { BusShape } from '../bus/seats';
import { busAxles } from '../bus/ground';
import type { CarDoor } from '../traffic/car-doors';
import { BUS_PANES, busBracket } from './bus-mirrors';
import { BusDetails } from './bus-details';
import type { Colour } from './bus-parts';
import { between, driverWall, HEAD_M, SILL_M } from './bus-windows';

const RUBBER: Colour = [0.051, 0.06, 0.071];
const BLACK: Colour = [0.085, 0.098, 0.105];
const PLASTIC: Colour = [0.22, 0.232, 0.256];
const STEEL: Colour = [0.53, 0.569, 0.604];
const BRIGHT: Colour = [0.918, 0.947, 0.959];
const GLASS: Colour = [0.592, 0.714, 0.8];
const JOINT: Colour = [0.234, 0.242, 0.268];
export const PLATE_OUT_M = 0.123;

function mirrors(m: BusDetails, shape: BusShape) {
  const { width, length } = shape;
  const front = -length / 2;
  for (const s of [-1, 1]) {
    const { x, y, z } = busBracket(shape, s);
    m.boxes.push([BLACK, 0.114, 0.171, 0.141, s * (width / 2 - 0.008), y, front + 0.035]);
    for (const dy of [-0.109, 0.018]) {
      m.tube(BLACK, 0.021, [s * (width / 2 - 0.022), y + dy, front + 0.066], [x, y + dy, z]);
      m.tube(BLACK, 0.02, [x, y + dy, z], [x, y + dy - 0.124, z + 0.019]);
    }
    m.pad(PLASTIC, BLACK, [x, y - 0.339, z], 0.234, 0.538, 0.146);
    // Two pieces of silvered glass face the driver, a wider-angle one below.
    for (const { drop, back, height, depth, pitch } of BUS_PANES)
      m.pad(
        pitch ? STEEL : GLASS,
        RUBBER,
        [x, y - drop, z + back],
        0.211,
        height,
        depth,
        Math.PI + pitch,
      );
  }
}

function grille(m: BusDetails, x: number, y: number, z: number, width: number, n: number) {
  const h = n * 0.049 + 0.023;
  m.pad(RUBBER, PLASTIC, [x, y, z], width, h, 0.045, Math.PI);
  for (let i = 0; i < n; i++) {
    const at = y + (i - (n - 1) / 2) * 0.049;
    m.boxes.push(
      [BLACK, width - 0.054, 0.021, 0.043, x, at, z + 0.031],
      [STEEL, width - 0.069, 0.007, 0.023, x, at + 0.013, z + 0.04],
    );
  }
}

function badge(m: BusDetails, y: number, z: number, body: Colour) {
  // Stamped diamond on the service hatch.
  for (const s of [-1, 1])
    for (const a of [-1, 1]) {
      const x = s * 0.133;
      m.tube(STEEL, 0.014, [0, y + a * 0.065, z], [x, y, z]);
      m.tube(BRIGHT, 0.006, [0, y + a * 0.065, z - 0.013], [x, y, z - 0.013]);
    }
  m.pad(body, BLACK, [0, y, z - 0.013], 0.118, 0.046, 0.026);
}

function ends(
  m: BusDetails,
  { width, length, floor: f, height }: BusShape,
  body: Colour,
  coach: boolean,
) {
  const end = length / 2;
  const bumper = coach ? body : PLASTIC;
  for (const s of [-1, 1]) {
    const pitch = s > 0 ? Math.PI : 0;
    const z = s * end;
    m.pad(body, body, [0, f + 0.333, z + s * 0.009], width + 0.009, 0.691, 0.059, pitch);
    m.pad(
      bumper,
      coach ? STEEL : BLACK,
      [0, f - 0.112, z + s * 0.026],
      width + 0.014,
      0.211,
      0.131,
      pitch,
    );
    m.pad(BLACK, RUBBER, [0, f - 0.103, z + s * 0.101], 0.533, 0.139, 0.034, pitch);
    m.pad(RUBBER, BLACK, [0, f - 0.219, z + s * 0.044], width - 0.028, 0.037, 0.076, pitch);
    m.boxes.push(
      [BLACK, width - 0.044, 0.019, 0.082, 0, f + 0.002, z + s * 0.038],
      [coach ? STEEL : BLACK, width - 0.127, 0.018, 0.026, 0, f - 0.054, z + s * 0.087],
      [coach ? STEEL : BLACK, width - 0.127, 0.013, 0.022, 0, f - 0.145, z + s * 0.09],
      [JOINT, width - 0.041, 0.009, 0.021, 0, f + 0.589, z + s * 0.033],
    );
    if (coach) {
      m.pad(body, JOINT, [0, f - 0.257, z], width, 0.112, 0.094, pitch);
      for (const a of [-1, 1])
        m.pad(BLACK, STEEL, [a * 0.733, f - 0.243, z + s * 0.073], 0.148, 0.057, 0.024, pitch);
    }
    // A black gasket stands proud around the variable LED board.
    m.pad(
      BLACK,
      PLASTIC,
      [s > 0 ? 0.6 : 0, height - 0.237, z],
      s > 0 ? 0.662 : 2.012,
      0.326,
      0.04,
      pitch,
    );
    m.boxes.push([BLACK, 0.108, 0.188, 1.49, s * width * 0.293, height + 0.126, 0.524]);
  }
  for (const s of [-1, 1]) {
    const x = 0.658 * s;
    m.boxes.push(
      [JOINT, 0.009, 0.632, 0.019, x, f + 0.323, -end - 0.035],
      [JOINT, 0.012, 0.61, 0.019, x, f + 0.328, end + 0.035],
    );
  }
  badge(m, f + 0.288, -end - 0.051, coach ? BLACK : body);
  grille(m, 0, f + 0.794, end + 0.042, coach ? 2.16 : 1.946, coach ? 6 : 8);
  if (coach) for (const s of [-1, 1]) grille(m, s * 0.426, f + 0.392, end + 0.043, 0.369, 5);
  else grille(m, 0, f + 0.313, end + 0.043, 1.142, 6);
  // Raised bezel above the rear glass and the two edges where the wipers park.
  m.boxes.push([BLACK, width - 0.12, 0.048, 0.073, 0, f + HEAD_M + 0.036, end + 0.015]);
}

function sides(m: BusDetails, shape: BusShape, driver: CarDoor, coach: boolean, band: Colour) {
  const { floor: f, width, length } = shape;
  const [a, b] = busAxles(length);
  for (const s of [-1, 1]) {
    const x = (width * s) / 2;
    const spans = s > 0 ? between(shape) : driverWall(shape, driver);
    for (const [from, to] of spans) {
      const z = (from + to) / 2;
      m.boxes.push(
        [BLACK, 0.024, 0.038, to - from, x, f + SILL_M - 0.039, z],
        [STEEL, 0.015, 0.011, to - from, x + s * 0.009, f + SILL_M - 0.023, z],
      );
      if (coach) m.boxes.push([band, 0.015, 0.061, to - from, x, f + 0.656, z]);
    }
    if (coach) {
      // Luggage doors with recessed pulls, clear of the wheel arches.
      const first = a + 0.665;
      const run = (b - first - 0.665) / 3;
      for (let i = 0; i <= 3; i++) {
        const z = first + i * run;
        m.boxes.push([JOINT, 0.009, 0.874, 0.012, x, f + 0.175, z]);
        if (i !== 3)
          m.boxes.push(
            [BLACK, 0.013, 0.081, 0.172, x + s * 0.006, f + 0.473, z + run / 2],
            [STEEL, 0.016, 0.018, 0.133, x + s * 0.011, f + 0.483, z + run / 2],
          );
      }
    }
    const z = length / 2 - 0.987;
    m.boxes.push([RUBBER, 0.014, 0.286, 1.096, x, f + 0.214, z]);
    for (let i = -3; i <= 3; i++)
      m.boxes.push([PLASTIC, 0.028, 0.016, 1.085, x + s * 0.014, f + 0.212 + i * 0.039, z]);
    for (const at of [a, b])
      m.boxes.push([RUBBER, 0.362, 0.27, 0.029, x - s * 0.205, 0.241, at + 0.57]);
  }
}

export function fittings(
  shape: BusShape,
  driver: CarDoor,
  body: Colour,
  band: Colour,
  coach: boolean,
) {
  const m = new BusDetails();
  mirrors(m, shape);
  ends(m, shape, body, coach);
  sides(m, shape, driver, coach, band);
  return m;
}
