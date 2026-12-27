// All rotating parts use the same inclined axis and the same contact circle
// as the two hand targets. Dimensions in this plane are measured in metres.
import {
  COLUMN_TILT_RAD,
  RIM_M,
  WHEEL_BELOW_EYE_M,
  WHEEL_FORWARD_M,
  type CarCabin,
} from '../../traffic/car-cabin';
import type { Fittings, Point } from './car-fittings';

const BLACK = 0x171a1c;
const SATIN = 0xb3b6b5;
const VINYL = 0x303235;
const DARK_METAL = 0x6a7175;

export function wheel(mesh: Fittings, cab: CarCabin, lean: boolean) {
  const classic = cab.style === 'classic';
  const x = -cab.x,
    y = cab.eye - WHEEL_BELOW_EYE_M,
    z = cab.z - WHEEL_FORWARD_M;
  const up = Math.cos(COLUMN_TILT_RAD),
    tilt = Math.sin(COLUMN_TILT_RAD),
    u = y * up - z * tilt;
  const at = (rx: number, h: number, d: number): Point => [
    x + rx,
    y + up * h + tilt * d,
    z - tilt * h + up * d,
  ];
  const steps = lean ? 16 : 32;
  const sections = lean ? 4 : 6;
  const tube = classic ? 0.014 : 0.018;
  const rim = (i: number, j: number): Point => {
    const a = (i / steps) * Math.PI * 2,
      b = (j / sections) * Math.PI * 2;
    const r = RIM_M + tube * Math.cos(b);
    return at(r * Math.cos(a), r * Math.sin(a), tube * Math.sin(b));
  };
  const normal = (i: number, j: number): Point => {
    const a = (2 * Math.PI * i) / steps,
      b = (2 * Math.PI * j) / sections;
    const radial = Math.sin(a) * Math.cos(b),
      axis = Math.sin(b);
    return [Math.cos(a) * Math.cos(b), up * radial + tilt * axis, -tilt * radial + up * axis];
  };
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < sections; j++) {
      mesh.column(
        j < 2 ? 0x26282a : BLACK,
        x,
        u,
        rim(i, j),
        rim(i + 1, j),
        rim(i + 1, j + 1),
        rim(i, j + 1),
        [normal(i, j), normal(i + 1, j), normal(i + 1, j + 1), normal(i, j + 1)],
      );
    }
  }

  const ev = cab.style === 'electric',
    utility = cab.style === 'utility';
  const face = (rgb: number, a: Point, b: Point, c: Point, d?: Point) =>
    mesh.column(rgb, x, u, a, b, c, d);
  // A spoke runs left to right in its own frame, flaring where it meets
  // the pad. Roll the same section down the wheel for the lower spokes.
  function spoke(a: number, inner: number, outer: number, grip: boolean) {
    const ca = Math.cos(a),
      sa = Math.sin(a);
    function xy(r: number, h: number, d: number) {
      return at(ca * r - sa * h, sa * r + ca * h, d);
    }
    const root = 0.034,
      end = RIM_M - 0.005;
    const bl = xy(root, -inner, 0.009),
      br = xy(end, -outer, 0.003);
    const tl = xy(root, inner, 0.009),
      tr = xy(end, outer, 0.003);
    const bl2 = xy(root, -inner, -0.019),
      br2 = xy(end, -outer, -0.012);
    const tl2 = xy(root, inner, -0.019),
      tr2 = xy(end, outer, -0.012);
    face(VINYL, bl, br, tr, tl);
    face(BLACK, tl, tr, tr2, tl2);
    face(BLACK, bl, bl2, br2, br);
    face(BLACK, bl2, tl2, tr2, br2);
    if (!grip) {
      if (!lean)
        face(
          DARK_METAL,
          xy(0.041, -inner * 0.51, 0.011),
          xy(0.16, -outer * 0.58, 0.006),
          xy(0.16, outer * 0.58, 0.006),
          xy(0.041, inner * 0.51, 0.011),
        );
      return;
    }
    const side = ca < 0 ? -1 : 1;
    const bottom = classic ? 0 : -side * 0.73;
    const trim = classic ? 0.005 : 0.003;
    const h = inner * bottom,
      t = outer * bottom;
    face(
      SATIN,
      xy(0.047, h - trim, 0.011),
      xy(0.151, t - trim, 0.006),
      xy(0.151, t + trim, 0.006),
      xy(0.047, h + trim, 0.011),
    );
    if (lean || classic || utility) return;
    const key = (colour: number, r: number, m: number, w: number, l: number, d: number) =>
      face(
        colour,
        xy(r - w, m - l, d),
        xy(r + w, m - l, d),
        xy(r + w, m + l, d),
        xy(r - w, m + l, d),
      );
    key(BLACK, 0.104, 0, 0.026, 0.014, 0.01);
    for (const rx of [0.093, 0.115]) {
      key(0x45484b, rx, 0, 0.0095, 0.011, 0.012);
      key(0xd8dddc, rx, 0, 0.0048, 0.001, 0.0135);
    }
    key(0xd8dddc, 0.115, 0, 0.001, 0.0048, 0.0135);
  }
  const sweep = classic ? 0 : ev ? 0.055 : utility ? -0.27 : -0.112;
  spoke(sweep, classic ? 0.018 : 0.032, classic ? 0.011 : 0.018, true);
  spoke(Math.PI - sweep, classic ? 0.018 : 0.032, classic ? 0.011 : 0.018, true);
  if (!ev && !classic) {
    if (lean) spoke(-Math.PI * 0.5, 0.024, 0.016, false);
    else
      for (const sign of [-1, 1])
        spoke(-Math.PI * 0.5 + sign * (utility ? 0.36 : 0.155), 0.016, 0.009, false);
  }

  // Rounded horn pad. The sides of the saloon pad draw in toward the lower
  // spoke, while the electric wheel has a broad two-spoke centre.
  const sides = lean ? 8 : 12;
  const curve = (i: number, scale: number, d: number) => {
    const a = (2 * Math.PI * i) / sides,
      c = Math.cos(a),
      s = Math.sin(a);
    const corner = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), ev ? 0.6 : 0.8);
    const f = classic ? 0.85 : utility ? 1 : 0.99;
    const w = ev ? 0.083 : 0.068 * (1 + (utility ? 0 : 0.22) * s);
    const half = classic ? 0.048 : ev ? 0.046 : 0.064;
    return at(w * corner(c) * scale * f, half * corner(s) * scale - 0.006, d);
  };
  const emboss = (i: number, scale: number, d: number) => {
    const a = (2 * Math.PI * i) / sides;
    return at(Math.cos(a) * scale, Math.sin(a) * scale * (ev ? 0.62 : 1), d);
  };
  const front = at(0, 0, 0.032);
  const mark = at(0, 0, 0.038);
  for (let i = 0; i < sides; i++) {
    const j = i + 1;
    const a = curve(i, 1, 0.012),
      b = curve(j, 1, 0.012);
    const c = curve(j, 0.89, 0.024),
      d = curve(i, 0.89, 0.024);
    face(BLACK, curve(i, 0.96, -0.019), curve(j, 0.96, -0.019), b, a);
    face(0x393c40, a, b, c, d);
    face(0x2d3034, d, c, front);
    const left = emboss(i, 0.019, 0.036),
      right = emboss(j, 0.019, 0.036);
    if (!lean) {
      face(
        i >= sides / 2 ? 0x8e999f : 0xd9e1eb,
        emboss(i, 0.024, 0.031),
        emboss(j, 0.024, 0.031),
        right,
        left,
      );
      face(BLACK, left, right, mark);
    } else face(DARK_METAL, left, right, mark);
  }
  const stripe = (ax: number, ay: number, bx: number, by: number) => {
    const w = 0.0018 / Math.hypot(ax - bx, ay - by);
    const dx = (ay - by) * w,
      dy = (bx - ax) * w;
    face(
      SATIN,
      at(ax - dx, ay - dy, 0.0395),
      at(bx - dx, by - dy, 0.0395),
      at(bx + dx, by + dy, 0.0395),
      at(ax + dx, ay + dy, 0.0395),
    );
  };
  stripe(-0.013, -0.006, 0.013, -0.006);
  stripe(-0.013, -0.006, 0, 0.008);
  stripe(0.013, -0.006, 0, 0.008);
  if (!lean) {
    // Stalks stay on the shroud when the wheel turns.
    for (const side of [-1, 1]) {
      mesh.box('interior', BLACK, x + 0.096 * side, y + 0.005, z - 0.073, 0.17, 0.014, 0.016);
      mesh.box('interior', 0x2b2e31, x + 0.168 * side, y + 0.006, z - 0.071, 0.062, 0.025, 0.025);
    }
  }
  mesh.box('interior', BLACK, x, y - 0.027, z - 0.091, 0.082, 0.084, 0.173);
}
