// A teaching specimen in local 3-D coordinates, independent of the forest's leaf cards.
import type { Kind } from './field-guide';

type Point = [number, number, number];
export interface Part {
  path: Point[];
  color: string;
  stroke: number;
}
const sin = Math.sin,
  cos = Math.cos;
const GOLDEN_ANGLE = 2.39996;
const twig = (x: number): Point => [x, 0.12 * x - 7 * cos(x / 54), 6 * sin(x / 42)];

export function specimen(id: Kind): Part[] {
  const parts: Part[] = [];
  function add(path: Point[], color: string, stroke = 0) {
    parts.push({ path, color, stroke });
  }
  function stem(a: Point, b: Point, width: number) {
    add([a, b], '#513420', width);
    add([a, b], '#996033', width * 0.68);
    add([a, b], '#bd8750', width * 0.22);
  }
  for (let x = -130; x < 130; x += 10) stem(twig(x), twig(x + 10), 7 - (x + 130) * 0.019);
  const greens = ['#335931', '#557c36', '#799345', '#3d682e'];
  function needle([x, y, z]: Point, angle: number, length: number, spread: number, i: number) {
    const tip: Point = [
      x + length * cos(spread),
      y + length * sin(spread) * sin(angle),
      z + length * sin(spread) * cos(angle),
    ];
    add([[x, y, z], tip], greens[i % 4]!, 1.5);
  }
  function leaf(x: number, sign: number, n: number) {
    const [a, b, c] = twig(x);
    const base: Point = [a + 8, b + 12 * sign, c];
    stem([a, b, c], base, 1.6);
    const long = id === 'willow' ? 70 : 64;
    const wide = id === 'willow' ? 5 : id === 'oak' ? 19 : 21;
    const point = (t: number, f: number): Point => {
      const w = wide * f;
      return [
        base[0] + long * t * 0.68 + w * 0.73,
        base[1] + sign * (long * t * 0.73 - w * 0.68),
        c + sin(t * 3.14) * (8 + n) + w * 0.27,
      ];
    };
    for (const side of [-1, 1]) {
      const edge: Point[] = [];
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const radius =
          id === 'oak'
            ? Math.pow(sin(Math.PI * t), 0.55) * (0.73 + 0.25 * cos(9 * Math.PI * t))
            : id === 'birch'
              ? Math.min(1, t * 5) * (1 - t) * 1.15 * (i % 2 ? 1 : 0.91)
              : sin(Math.PI * t);
        edge.push(point(t, radius * side));
      }
      add([...edge, point(0.5, 0), base], side === 1 ? '#526e2e' : '#77983c');
      for (let i = 7; i < 57; i += 8) add([point((i - 6) / 64, 0), edge[i]!], '#a5b958', 0.65);
    }
    add([base, point(0.5, 0), point(1, 0)], '#cad088', 1.1);
  }
  // Rings of overlapping scales, from stalk to tip. Negative lengths hang down.
  function fruit(x: number, length: number, radius: number, shape: 'cone' | 'acorn' | 'catkin') {
    const [a, b, c] = twig(x),
      sign = Math.sign(length);
    const y = b + sign * 14;
    stem([a, b, c], [a, y, c], 2.6);
    const rows = Math.ceil(Math.abs(length) / 5);
    for (let j = 0; j < rows; j++) {
      const t = (j + 0.5) / rows;
      const cup = shape === 'acorn' && t < 0.36;
      const width =
        radius * (shape === 'catkin' ? 1 : Math.pow(sin(t * Math.PI), 0.4)) * (cup ? 1.18 : 1);
      for (let k = 0; k < 10; k++) {
        const angle = ((k + 0.5 * (j % 2)) * Math.PI) / 5;
        const at = (h: number, v: number, r: number): Point => [
          a + width * r * cos(angle + h) + t * 5,
          y + t * length + v * sign,
          c + width * r * sin(angle + h),
        ];
        const flat = shape === 'acorn' && !cup;
        const shade = Math.round(31 + 9 * cos(angle) + t * 6 + (j % 2) * 2);
        const face = flat ? `hsl(32 57% ${shade + 9}%)` : `hsl(26 48% ${shade}%)`;
        add(
          [
            at(-0.52, -4, 1),
            at(0.52, -4, 1),
            at(0.42, 3, 1),
            at(0, 5, flat ? 1 : 1.22),
            at(-0.42, 3, 1),
          ],
          face,
        );
        if (!flat) add([at(-0.4, 3, 1), at(0, 5, 1.22), at(0.4, 3, 1)], '#e5b373', 0.8);
      }
    }
  }
  if (id === 'pine') {
    for (let i = 0; i < 36; i++) {
      const root = twig(-104 + i * 5.5);
      for (const opening of [-0.085, 0.085])
        needle(root, i * GOLDEN_ANGLE, 54 + 8 * sin(i), 0.93 + opening, i);
    }
    fruit(-88, -39, 14, 'cone');
  } else if (id === 'spruce') {
    for (let i = 0; i < 176; i++)
      needle(twig(-116 + i * 1.4), i * GOLDEN_ANGLE, 18 + 3 * cos(i), 1.1, i);
    fruit(-78, -60, 11, 'cone');
    fruit(40, -71, 13, 'cone');
  } else if (id === 'larch') {
    for (let k = 0; k < 9; k++) {
      const p = twig(-110 + 27 * k),
        side = k % 2 ? -1 : 1;
      const bud: Point = [p[0] + 2, p[1] + side * 6, p[2]];
      stem(p, bud, 4);
      for (let i = 0; i < 22; i++) {
        const a = i * GOLDEN_ANGLE,
          spread = 0.25 + i * 0.036;
        add(
          [
            bud,
            [
              bud[0] + 36 * sin(spread) * cos(a),
              bud[1] + side * 36 * cos(spread),
              bud[2] + 36 * sin(spread) * sin(a),
            ],
          ],
          greens[i % 4]!,
          1.25,
        );
      }
    }
    fruit(-31, 29, 11, 'cone');
    fruit(80, 24, 9, 'cone');
  } else {
    for (let i = 0; i < 6; i++) leaf(-120 + i * 39, i % 2 ? -1 : 1, i);
    if (id === 'oak') fruit(44, -38, 13, 'acorn');
    if (id === 'birch') for (const x of [-106, -94, 57]) fruit(x, -37, 4, 'catkin');
  }
  return parts;
}
