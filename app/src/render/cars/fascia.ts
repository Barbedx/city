// Body sections in metres. The same curved surface carries the aperture, return,
// ribs and mouldings so that all of them follow the rake and crown of the panel.
import type { PartClass } from '../../traffic/car-parts';
import type { Fittings, Point } from './car-fittings';

export const RUBBER = 0x141820;
export const BRIGHT = 0xd5dfe6;
const SLATE = 0x434b54;

export class Fascia {
  constructor(
    private mesh: Fittings,
    private centreY: number,
    private centreZ: number,
    private crown: number,
    private rake: number,
    private rise = 0,
  ) {}

  // For a rear panel reverse x as well as depth, keeping the winding of the front.
  point(x: number, y: number, depth: number): Point {
    const sign = this.centreZ < 0 ? 1 : -1;
    return [
      sign * x,
      this.centreY + y + this.rise * Math.abs(x),
      this.centreZ + sign * (this.crown * x * x + this.rake * y - depth),
    ];
  }

  strip(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    d0: number,
    d1: number,
    part: PartClass,
    rgb: number,
  ) {
    const count = Math.ceil((x1 - x0) / 0.146);
    for (let i = 0; i < count; i++) {
      const a = x0 + ((x1 - x0) * i) / count,
        b = x0 + ((x1 - x0) * (i + 1)) / count;
      this.mesh.face(
        part,
        rgb,
        this.point(a, y0, d0),
        this.point(a, y1, d1),
        this.point(b, y1, d1),
        this.point(b, y0, d0),
      );
    }
  }

  // A projecting blade with a dark underside and a rolled top edge.
  blade(half: number, y: number, height: number, depth: number, part: PartClass, rgb: number) {
    const lo = y - height / 2,
      hi = y + height / 2;
    this.strip(-half, half, lo, lo, 0, depth, 'trim', RUBBER);
    this.strip(-half, half, lo, hi, depth, depth + 0.003, part, rgb);
    this.strip(-half, half, hi, hi, depth + 0.003, -0.008, part, rgb);
  }

  grille(
    top: number,
    bottom: number,
    height: number,
    ribs: number,
    vertical: boolean,
    finish: PartClass,
    frame = BRIGHT,
  ) {
    const h = height / 2;
    const edge = (x: number, y: number, d: number) =>
      this.point(x * (bottom + ((top - bottom) * (y + h)) / height), y, d);
    const tint = finish === 'chrome' ? BRIGHT : SLATE;
    const border = frame === RUBBER ? 'trim' : 'chrome';
    for (let i = 0; i < 8; i++) {
      const u = i / 4 - 1,
        v = u + 0.25;
      this.mesh.face(
        'trim',
        0x090c10,
        edge(u, -h, 0),
        edge(u, h, 0),
        edge(v, h, 0),
        edge(v, -h, 0),
      );
    }
    for (const s of [-1, 1]) {
      const x = s;
      this.mesh.face(
        border,
        frame,
        edge(x, -s * h, 0),
        edge(x, s * h, 0),
        edge(x * 0.956, s * h, 0.023),
        edge(x * 0.956, -s * h, 0.023),
      );
      this.mesh.face(
        'trim',
        RUBBER,
        edge(x, -s * h, 0),
        edge(x, s * h, 0),
        edge(x, s * h, -0.05),
        edge(x, -s * h, -0.05),
      );
      const half = s > 0 ? top : bottom;
      this.strip(-half, half, s * h - 0.008, s * h + 0.008, 0.022, 0.021, border, frame);
      this.strip(-half, half, s * h + 0.008, s * h + 0.008, 0.021, -0.04, 'trim', SLATE);
    }
    for (let i = 1; i <= ribs; i++) {
      const u = (i / (ribs + 1)) * 2 - 1;
      if (vertical) {
        const r = 0.006 / top;
        const fin = (a: number, b: number, d: number, e: number, part: PartClass, colour: number) =>
          this.mesh.face(
            part,
            colour,
            edge(a, -h, d),
            edge(a, h, d),
            edge(b, h, e),
            edge(b, -h, e),
          );
        fin(u - r * 2, u - r, 0, 0.017, 'trim', SLATE);
        fin(u - r, u + r, 0.017, 0.019, finish, tint);
        fin(u + r, u + r * 2, 0.019, 0, 'trim', RUBBER);
      } else this.blade(bottom + (top - bottom) * (u + 1) * 0.5, h * u, 0.009, 0.014, finish, tint);
    }
  }

  // Oval metal bezel around a recessed enamel centre.
  medallion(rx: number, ry: number, colour = RUBBER) {
    const pt = (i: number, r: number, d: number) =>
      this.point(rx * r * Math.cos((i * Math.PI) / 8), -ry * r * Math.sin((i * Math.PI) / 8), d);
    for (let i = 0; i < 16; i++) {
      this.mesh.face(
        'chrome',
        BRIGHT,
        pt(i, 1, 0.014),
        pt(i + 1, 1, 0.014),
        pt(i + 1, 0.84, 0.042),
        pt(i, 0.84, 0.042),
      );
      this.mesh.face(
        'chrome',
        SLATE,
        pt(i, 0.84, 0.042),
        pt(i + 1, 0.84, 0.042),
        pt(i + 1, 0.73, 0.031),
        pt(i, 0.73, 0.031),
      );
      this.mesh.face('gloss', colour, pt(i, 0.73, 0.031), pt(i + 1, 0.73, 0.031), pt(i, 0, 0.034));
    }
  }
}
