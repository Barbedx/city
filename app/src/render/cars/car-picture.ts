// Occupied rectangle of a vehicle picture in source pixels. The three
// palette-only shells, for example, no longer sample their baked-in plates.
import { PART_CLASS } from '../../traffic/car-parts';
import { CAR_VERTEX_BYTES, PLAIN_TINT, WHEEL_SHIFT } from './car-format';
import { MIP_RIM_PX, type PictureArea, type SheetCell, type SheetLayout } from './car-sheet';

// One texel at the coarsest mip spans MIP_RIM_PX source pixels. Leave four of
// those texels on each side for the 8x anisotropic footprint.
const MARGIN_PX = 4 * MIP_RIM_PX;
const UV_ONE = 65535;
export function sampledArea(
  vertices: Uint8Array,
  { width, height }: { width: number; height: number },
): PictureArea | undefined {
  const words = new Uint16Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 2);
  let minX = UV_ONE,
    minY = UV_ONE,
    maxX = 0,
    maxY = 0;
  for (let at = 0; at < words.length; at += CAR_VERTEX_BYTES / 2) {
    const code = words[at + 3]!,
      part = code & 15;
    // Match the model-atlas branch in car-vertex. The wheel lathe uses
    // (0,0) for vertices without a picture, even on textured wheels.
    if (
      code & PLAIN_TINT ||
      part === PART_CLASS.plate ||
      part === PART_CLASS.panel ||
      part === PART_CLASS.cloth
    )
      continue;
    const u = words[at + 6]!,
      v = words[at + 7]!;
    if ((code & (PLAIN_TINT - 1)) >> WHEEL_SHIFT && !u && !v) continue;
    minX = Math.min(minX, u);
    minY = Math.min(minY, v);
    maxX = Math.max(maxX, u);
    maxY = Math.max(maxY, v);
    if (!minX && !minY && maxX === UV_ONE && maxY === UV_ONE) return;
  }
  if (maxX < minX) return;
  // Align the crop with the mip grid, so every retained texel has the
  // same children and UV derivatives keep selecting the original mip.
  const low = (uv: number, side: number) =>
    Math.max(0, Math.floor((uv * side) / UV_ONE / MIP_RIM_PX) * MIP_RIM_PX - MARGIN_PX);
  const high = (uv: number, side: number) =>
    Math.min(side, Math.ceil((uv * side) / UV_ONE / MIP_RIM_PX) * MIP_RIM_PX + MARGIN_PX);
  const x = low(minX, width),
    y = low(minY, height);
  const w = high(maxX, width) - x,
    h = high(maxY, height) - y;
  if (w === width && h === height) return;
  return { width: w, height: h, source: { x, y, width, height } };
}

export function picturePlace({ x, y, width, height, source }: SheetCell, layout: SheetLayout) {
  return [
    (x - (source?.x ?? 0)) / layout.width,
    (y - (source?.y ?? 0)) / layout.height,
    (source?.width ?? width) / layout.width,
    (source?.height ?? height) / layout.height,
  ] as const;
}
