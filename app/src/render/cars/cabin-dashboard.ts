import { cluster } from './cabin-cluster';
import { wheel } from './cabin-wheel';
import type { CarCabin } from '../../traffic/car-cabin';
import type { Fittings } from './car-fittings';
import { WINDSCREENS } from './car-windscreens';

const TOP = 0x32393e;
const FASCIA = 0x494e51;
const BLACK = 0x171a1c;
const SATIN = 0xb3b6b5;

export function dashboard(mesh: Fittings, c: CarCabin, model: string, lean: boolean) {
  const { x, top, edge, half, style } = c;
  const electric = style === 'electric',
    classic = style === 'classic';
  const leading = WINDSCREENS[model]![1]! + 0.045;
  const back = Math.min(edge - 0.05, leading);
  const box = (rgb: number, x: number, y: number, z: number, w: number, h: number, d: number) =>
    mesh.box('interior', rgb, x, y, z, w, h, d);
  // Curved front edge and soft lip above the glovebox.
  box(FASCIA, 0, top - 0.191, edge - 0.072, half * 2, 0.312, 0.138);
  box(TOP, 0, top - 0.041, (edge + back) * 0.5, half * 2, 0.078, edge - back);
  box(classic ? 0x78523b : 0x808689, 0, top - 0.084, edge + 0.004, half * 1.98, 0.014, 0.017);
  box(0x252928, x, top - 0.198, edge + 0.009, x * 1.18, 0.181, 0.019);
  box(FASCIA, x, top - 0.198, edge + 0.02, x * 1.15, 0.172, 0.008);
  box(BLACK, x, top - 0.148, edge + 0.029, 0.093, 0.017, 0.017);

  const vent = (atX: number, y: number, w: number) => {
    box(BLACK, atX, y, edge + 0.024, w, 0.064, 0.03);
    if (!lean)
      for (let k = -1; k <= 1; k++)
        box(FASCIA, atX, y + k * 0.016, edge + 0.041, w * 0.945, 0.006, 0.008);
    box(0x8c9395, atX, y, edge + 0.046, 0.021, 0.01, 0.011);
  };
  vent(half - 0.086, top - 0.044, 0.118);
  vent(-half + 0.086, top - 0.044, 0.118);
  vent(-0.069, top - 0.046, 0.119);
  vent(0.069, top - 0.046, 0.119);
  cluster(mesh, c, lean);
  box(TOP, 0, top - 0.259, edge + 0.035, 0.273, 0.348, 0.115);
  box(BLACK, 0, top - 0.157, edge + 0.097, 0.237, 0.113, 0.028);
  mesh.panel(electric ? 3 : 2, 0, top - 0.157, edge + 0.112, 0.222, 0.098);
  for (let i = -1; i < 2; i++) {
    box(i === 1 ? 0x92372f : 0x9ca6ad, i * 0.076, top - 0.258, edge + 0.098, 0.041, 0.041, 0.017);
    box(BLACK, i * 0.076, top - 0.258, edge + 0.108, 0.034, 0.034, 0.012);
    box(SATIN, i * 0.076, top - 0.248, edge + 0.115, 0.004, 0.01, 0.004);
  }
  wheel(mesh, c, lean);
}
