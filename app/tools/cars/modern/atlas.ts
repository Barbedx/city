// The picture of one car modelled in code (both ends, one flank, its plate and two swatches) and
// the placing of the triangles on it.
import { ATLAS_SURFACE } from '../../../src/traffic/car-parts';
import { blank, drawScaled, encodeWebp } from '../image';
import { PLATE_MATERIAL } from '../details';
import type { ModelTriangle } from '../mesh';
import { drawPlate } from '../plate';
import { areaNormal, unit } from '../soup';
import { Canvas } from './art';
import type { Profile } from './loft';
import { drawOwnPlate } from './plate-art';
import { PICTURED } from './soup';
import type { Design } from './types';

const SIZE = { width: 1024, height: 512 };
const SIDE = { x: 0, y: 0, width: 1024, height: 288 };
const OPPOSITE = { ...SIDE, y: 512 };
const HOOD = { x: 0, y: 808, width: 512, height: 208 };
const FRONT = { x: 0, y: 296, width: 384, height: 216 };
const REAR = { x: 392, y: 296, width: 384, height: 216 };
const PLATE = { x: 784, y: 296, width: 236, height: 53 };
const PAINT_SWATCH = { x: 784, y: 360, width: 48, height: 48 };
const PLAIN_SWATCH = { x: 844, y: 360, width: 48, height: 48 };
/** Half the width the end pictures show, m. */
const END_HALF_M = 1;
/** Faces that look more upwards than this take the bare paint. */
const UPWARD = 0.75;
/** Faces that look more along the car than this take an end picture. */
const ENDWARD = 0.55;

export function atlasFor(design: Design, profile: Profile, gamePlate: string) {
  const alpha = Math.round(ATLAS_SURFACE.plain * 255);
  const paint = Math.round(ATLAS_SURFACE.paint * 255);
  // Neutral sheet reflects the per-instance lacquer. Artwork covers its paint mask.
  const neutral = [248, 248, 248] as const;
  const { length } = profile.shape;
  const top = profile.height + 0.05;
  const canvas = (box: typeof SIDE, left: number, right: number): Canvas =>
    new Canvas(box.width, box.height, left, right, top, neutral, paint);
  const side = canvas(SIDE, 0, length);
  const police = design.role === 'police';
  const oppositeSide = police ? canvas(OPPOSITE, length, 0) : side;
  const hoodDepth = profile.shape.screen[0];
  const hood = design.hoodArtwork
    ? new Canvas(HOOD.width, HOOD.height, END_HALF_M, -END_HALF_M, hoodDepth, neutral, paint)
    : undefined;
  const height = police ? 1024 : SIZE.height;
  // Looking at the nose, the car's +x is on the left.
  const front = canvas(FRONT, END_HALF_M, -END_HALF_M);
  const rear = canvas(REAR, -END_HALF_M, END_HALF_M);

  const inside = (box: typeof SIDE, u: number, v: number): [number, number] => [
    (box.x + Math.min(1, Math.max(0, u)) * box.width) / SIZE.width,
    (box.y + Math.min(1, Math.max(0, v)) * box.height) / height,
  ];

  /** Sets where on the picture every corner of the triangle lies. */
  function place(triangle: ModelTriangle): ModelTriangle {
    const n = unit(areaNormal(triangle));
    const corners = triangle.corners.map(corner => {
      const [x, y, z] = corner.p;
      let uv: [number, number];
      if (triangle.material === PLATE_MATERIAL) uv = inside(PLATE, corner.uv[0], 1 - corner.uv[1]);
      else if (triangle.material !== PICTURED) uv = inside(PLAIN_SWATCH, 0.5, 0.5);
      else if (n[1] > UPWARD)
        uv =
          hood && triangle.corners.every(c => c.p[2] + length / 2 <= hoodDepth)
            ? inside(HOOD, ...hood.share(x, z + length / 2))
            : inside(PAINT_SWATCH, 0.5, 0.5);
      else if (Math.abs(n[2]) > ENDWARD)
        uv = inside(n[2] < 0 ? FRONT : REAR, ...(n[2] < 0 ? front : rear).share(x, y));
      else if (police && n[0] > 0) uv = inside(OPPOSITE, ...oppositeSide.share(z + length / 2, y));
      else uv = inside(SIDE, ...side.share(z + length / 2, y));
      return { ...corner, uv };
    });
    return { ...triangle, corners: corners as ModelTriangle['corners'] };
  }

  function encode(): Uint8Array {
    const pixels = blank(SIZE.width, height, [...neutral, paint]);
    side.drawInto(pixels, SIDE.x, SIDE.y);
    if (police) oppositeSide.drawInto(pixels, OPPOSITE.x, OPPOSITE.y);
    hood?.drawInto(pixels, HOOD.x, HOOD.y);
    front.drawInto(pixels, FRONT.x, FRONT.y);
    rear.drawInto(pixels, REAR.x, REAR.y);
    const picture = design.ownPlate
      ? drawOwnPlate(design.ownPlate, alpha)
      : drawPlate(gamePlate, alpha);
    drawScaled(pixels, picture, PLATE.x, PLATE.y, PLATE.width, PLATE.height);
    const plain = blank(1, 1, [255, 255, 255, alpha]);
    drawScaled(pixels, plain, PLAIN_SWATCH.x, PLAIN_SWATCH.y, 48, 48);
    return encodeWebp(pixels);
  }

  return { side, oppositeSide, front, rear, hood, place, encode };
}
