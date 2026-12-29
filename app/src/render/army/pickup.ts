// Four-door field truck. The cab, open bed and flares meet at the wheel openings.
import { PICKUP } from '../../army/carrier';
import { BusDetails } from '../bus-details';
import { paint as p, sides, type Vec, marker } from './paint';
import { BELT_M, COWL_Z, pickupFront, SIDE_M, WING_Z } from './pickup-front';

const END = PICKUP.length / 2;
const BACK = 0.955;
const BED = 1.012;
const RAIL = 1.342;
const FENDER = 0.537;
function arches(b: BusDetails, s: number) {
  const x = s * SIDE_M;
  for (const e of sides) {
    const centre = e * PICKUP.axle;
    const rim = (i: number, r: number, w: number): Vec => {
      const a = (i * Math.PI) / 18;
      return [s * w, PICKUP.radius + r * Math.sin(a), centre + r * Math.cos(a)];
    };
    for (let i = 0; i < 18; i++) {
      const a = rim(i, FENDER, SIDE_M),
        c = rim(i + 1, FENDER, SIDE_M);
      const lip = rim(i, 0.476, 0.967),
        next = rim(i + 1, 0.476, 0.967);
      const inner = rim(i, 0.45, 0.965),
        second = rim(i + 1, 0.45, 0.965);
      const normal = [s, 0, 0] as const;
      b.panel(p.field, a, c, [x, 1.05, c[2]], [x, 1.05, a[2]], normal);
      b.panel(p.field, a, lip, next, c, normal);
      b.panel(p.rubber, lip, inner, second, next, normal);
      b.panel(p.black, inner, second, rim(i + 1, 0.45, 0.592), rim(i, 0.45, 0.592), [0, -1, 0]);
    }
  }
  const outer = PICKUP.axle + FENDER,
    inner = PICKUP.axle - FENDER;
  for (const [a, c] of [
    [WING_Z, -outer],
    [-inner, BACK],
    [BED, inner],
  ] as const) {
    b.panel(p.field, [x, 0.399, a], [x, 0.399, c], [x, 1.05, c], [x, 1.05, a], [s, 0, 0]);
  }
  // The rear quarter kicks up to meet the step bumper.
  b.panel(
    p.field,
    [x, 0.399, outer],
    [x, 0.586, END - 0.04],
    [x, 1.05, END - 0.04],
    [x, 1.05, outer],
    [s, 0, 0],
  );
  b.panel(
    p.rubber,
    [x, 0.399, outer],
    [s * 0.61, 0.399, outer],
    [s * 0.61, 0.586, END - 0.04],
    [x, 0.586, END - 0.04],
    [0, -1, 0],
  );
  b.boxes.push(
    [p.rubber, 0.165, 0.064, 1.95, x, 0.374, -0.034],
    [p.edge, 0.024, 0.013, 1.89, s * 0.995, 0.392, -0.034],
  );
}

// Tumblehome: narrow the roof above a high shoulder, rounding both ends.
function cab(b: BusDetails, s: number) {
  const outside = [s, 0, 0] as const;
  const pane = (z: number, y: number): Vec => [s * (SIDE_M - 0.266 * (y - BELT_M)), y, z];
  const arc = [
    pane(COWL_Z, BELT_M),
    pane(-0.806, 1.77),
    pane(-0.645, 1.832),
    pane(0.58, 1.832),
    pane(0.754, 1.784),
    pane(0.838, 1.699),
    pane(BACK, BELT_M),
  ];
  const frame = [
    pane(-1.194, 1.284),
    pane(-0.768, 1.712),
    pane(-0.62, 1.758),
    pane(0.514, 1.758),
    pane(0.618, 1.723),
    pane(0.677, 1.633),
    pane(0.729, 1.31),
  ];
  const centre = pane(-0.15, 1.52);
  for (let i = 0; i < arc.length; i++) {
    const j = (i + 1) % arc.length;
    const a = arc[i]!,
      c = arc[j]!,
      m = frame[i]!,
      n = frame[j]!;
    b.panel(p.field, a, c, n, m, outside);
    b.panel(p.lens, m, n, centre, centre, outside);
    b.tube(p.black, 0.014, m, n);
    if (i >= 6) continue;
    const front = i === 0,
      rear = i >= 4;
    const inner = (q: Vec): Vec => [
      0,
      q[1] + (q[1] - BELT_M) * 0.102,
      q[2] + (front ? -0.002 : rear ? 0.003 : 0),
    ];
    const inside = (q: Vec): Vec => [q[0] * 0.922, q[1] + (q[1] - BELT_M) * 0.008, q[2]];
    const orientation: Vec = front ? [0, 0, -1] : rear ? [0, 0, 1] : [0, 1, 0];
    b.panel(p.field, a, c, inside(c), inside(a), orientation);
    b.panel(
      front || i === 5 ? p.lens : p.field,
      inside(a),
      inside(c),
      inner(c),
      inner(a),
      orientation,
    );
    if (front || i === 5) b.tube(p.black, 0.014, inside(a), inside(c));
  }
  const post = (z: number, y: number): Vec => {
    const [x] = pane(z, y);
    return [x + s * 0.009, y, z];
  };
  b.panel(
    p.black,
    post(-0.257, 1.292),
    post(-0.126, 1.297),
    post(-0.09, 1.756),
    post(-0.224, 1.756),
    outside,
  );
  b.panel(
    p.black,
    post(-1.182, 1.284),
    post(-0.963, 1.286),
    post(-0.989, 1.478),
    post(-0.989, 1.478),
    outside,
  );
  const x = s * SIDE_M;
  b.tube(p.black, 0.011, [s * 0.08, 1.297, COWL_Z + 0.016], [s * 0.71, 1.326, COWL_Z + 0.04]);
  b.tube(p.rubber, 0.012, [s * 0.52, 1.272, COWL_Z - 0.006], [s * 0.36, 1.311, COWL_Z + 0.024]);
  b.panel(p.field, [x, 1.05, COWL_Z], [x, 1.05, BACK], arc[6]!, arc[0]!, outside);
  b.tube(p.leaf, 0.012, [x, 1.214, COWL_Z], [x, 1.242, BACK]);
  for (const z of [-1.013, -0.188, 0.768]) b.tube(p.black, 0.005, [x, 0.44, z], [x, 1.265, z]);
  for (const z of [-0.349, 0.547]) {
    b.boxes.push([p.black, 0.017, 0.047, 0.187, x, 1.159, z]);
    b.tube(p.steel, 0.016, [s * 0.941, 1.161, z - 0.076], [s * 0.941, 1.161, z + 0.076]);
  }
  b.tube(p.black, 0.031, [s * 0.898, 1.317, -1.054], [s * 1.033, 1.391, -1.04]);
  b.pad(p.black, p.steel, [s * 1.036, 1.409, -1.048], 0.214, 0.139, 0.125);
  b.boxes.push([p.glint, 0.165, 0.014, 0.009, s * 1.042, 1.411, -1.112]);
}

function platform(b: BusDetails, s: number) {
  const x = s * SIDE_M;
  b.boxes.push(
    [p.field, 0.107, RAIL - 0.86, END - BED, x - s * 0.055, (RAIL + 0.86) / 2, (END + BED) / 2],
    [p.black, 0.117, 0.04, END - BED, x - s * 0.052, RAIL + 0.01, (END + BED) / 2],
    [p.red, 0.16, 0.387, 0.083, x - s * 0.071, 1.055, END - 0.039],
    [p.glint, 0.161, 0.075, 0.089, x - s * 0.071, 1.032, END - 0.038],
    [p.red, 0.011, 0.331, 0.109, x, 1.045, END - 0.096],
    [p.black, 0.024, 0.834, BED - BACK, x - s * 0.015, 0.84, (BACK + BED) / 2],
  );
  marker(b, s, SIDE_M, 1.126, 2.258, 0.204);
  b.tube(p.steel, 0.046, [s * 0.852, RAIL, 1.134], [s * 0.742, 1.839, 1.087], 10);
  b.tube(p.steel, 0.04, [s * 0.852, RAIL, 1.873], [s * 0.746, 1.83, 1.092], 10);
}
export function pickupBody() {
  const b = new BusDetails();
  pickupFront(b);
  b.boxes.push(
    [p.rubber, 1.812, 0.096, 0.061, 0, 0.71, END - 0.04],
    [p.black, 1.809, 0.048, 0.115, 0, RAIL + 0.003, END - 0.064],
    [p.black, 1.24, 0.312, PICKUP.length - 0.39, 0, 0.52, 0],
    [p.leaf, 1.772, 0.41, BACK - COWL_Z, 0, 1.057, (BACK + COWL_Z) / 2],
    [p.field, 1.795, 0.413, 1.905, 0, 0.636, -0.017],
    [p.forest, 1.814, 0.095, END - BED, 0, 0.835, (END + BED) / 2],
    [p.field, 1.805, 0.468, 0.091, 0, 1.104, BED + 0.04],
    [p.field, 1.706, 0.584, 0.102, 0, 1.032, END - 0.057],
    [p.black, 1.843, 0.153, 0.169, 0, 0.615, END - 0.087],
    [p.black, 0.279, 0.079, 0.04, 0, 1.215, END - 0.019],
    [p.steel, 0.471, 0.115, 0.02, 0, 0.901, END - 0.009],
  );
  for (let i = -5; i <= 5; i++)
    b.boxes.push([p.steel, 0.034, 0.026, 1.45, i * 0.154, 0.886, 1.823]);
  for (const s of sides) {
    arches(b, s);
    cab(b, s);
    platform(b, s);
  }
  b.tube(p.steel, 0.046, [-0.755, 1.839, 1.087], [0.755, 1.839, 1.087], 10);
  b.turn(
    [0, 0.844, 1.52],
    [0, 1, 0],
    16,
    [
      [0.185, 0, 0, p.black],
      [0.142, 1.017, 0, p.steel],
      [0.39, 1.107, 1, p.leaf],
    ],
    true,
  );
  return b.data();
}
