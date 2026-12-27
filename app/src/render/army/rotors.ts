import { BusDetails } from '../bus-details';
import { paint as p, type Vec } from './paint';

const BLADES = 5;
const TAIL_BLADES = 3;
const TIP_M = 10.4;

// The tips rise slightly under lift. Thin trailing sweeps use a translucent
// material so that the fast blades read in motion without a solid dark disc.
export function blades(tail: boolean, sweep: boolean) {
  const b = new BusDetails();
  const count = tail ? TAIL_BLADES : BLADES;
  const scale = tail ? 0.192 : 1;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const at = (d: number, side: number, y: number, offset = 0): Vec => {
      const c = Math.cos(angle + offset),
        s = Math.sin(angle + offset);
      const x = scale * (d * c + side * s),
        z = scale * (side * c - d * s);
      return tail ? [y * scale, x, z] : [x, y * scale, z];
    };
    const up: Vec = tail ? [1, 0, 0] : [0, 1, 0];
    if (sweep) {
      for (let j = 0; j < 4; j++) {
        const a = -0.093 * j;
        b.panel(
          p.steel,
          at(1.3, 0, 0, a),
          at(TIP_M, 0, 0.294, a),
          at(TIP_M, 0, 0.294, a - 0.093),
          at(1.3, 0, 0, a - 0.093),
          up,
        );
      }
      continue;
    }
    b.tube(p.steel, 0.077 * scale, at(0.13, 0, 0), at(1.52, 0, 0), 8);
    b.tube(p.edge, 0.041 * scale, at(0.23, 0, -0.477), at(1.222, 0, 0));
    const segments = [
      [0.88, 1.56, p.leaf],
      [1.56, 9.82, p.rubber],
      [9.82, TIP_M, p.sun],
    ] as const;
    for (const [a, d, c] of segments) {
      const ya = a * 0.03,
        yd = d * 0.03;
      b.panel(
        c,
        at(a, -0.261, ya),
        at(a, 0.263, ya - 0.058),
        at(d, 0.263, yd - 0.058),
        at(d, -0.261, yd),
        up,
      );
      b.panel(
        p.edge,
        at(a, -0.264, ya),
        at(a, -0.263, ya - 0.06),
        at(d, -0.263, yd - 0.06),
        at(d, -0.264, yd),
        at(0, -1, 0),
      );
    }
  }
  return b.data();
}
