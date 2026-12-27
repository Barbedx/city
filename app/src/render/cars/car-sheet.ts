// Where the pictures of the cars lie in one texture array: large ones have a layer of their own,
// small ones share. Pure layout first, then the GPU side.
import type { RawGl } from '../city/city-layer';
import { resetUnpacking } from '../city/gl-program';

export interface SheetCell {
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

const MIP_LEVELS = 5;
/** Each side of a cell keeps one full texel at the coarsest level. */
const RIM = 1 << (MIP_LEVELS - 1);
const aligned = (pixels: number): number => Math.ceil(pixels / RIM) * RIM;

interface SheetLayout {
  cells: SheetCell[];
  width: number;
  height: number;
  layers: number;
}

/** Account for exactly the five levels allocated by texStorage3D. */
export function sheetBytes({ width, height, layers }: SheetLayout): number {
  let pixels = 0;
  for (let level = 0; level < MIP_LEVELS; level++) pixels += (width >> level) * (height >> level);
  return pixels * layers * 4;
}

/**
 * Rows of pictures in descending height. The longest dimension of a source picture sets the width
 * only. A 1024 × 1056 layer fits two 1024 × 512 images and their rims where a square takes two layers.
 */
export function layoutSheet(
  sizes: readonly { width: number; height: number }[],
  width: number,
  limit = width,
): SheetLayout {
  const cells: SheetCell[] = [];
  const shelves: { height: number; x: number; cells: SheetCell[] }[] = [];
  const order = sizes
    .map((_, i) => i)
    .sort((a, b) => sizes[b]!.height - sizes[a]!.height || sizes[b]!.width - sizes[a]!.width);
  for (const i of order) {
    const size = sizes[i]!;
    if (size.width > width || size.height > limit)
      throw new Error('car picture exceeds texture size');
    let shelf = shelves.find(row => row.x + size.width <= width);
    if (!shelf) {
      shelf = { height: aligned(size.height), x: 0, cells: [] };
      shelves.push(shelf);
    }
    const cell = { layer: 0, x: shelf.x, y: 0, width: size.width, height: size.height };
    shelf.cells.push(cell);
    cells[i] = cell;
    shelf.x += aligned(size.width) + RIM * 2;
  }
  // Score layer heights at mip boundaries. The same row order is used when writing the winner.
  const used = new Int32Array(shelves.length);
  function stack(height: number, write = false): number {
    let layers = 0;
    for (const shelf of shelves) {
      let layer = 0;
      while (layer < layers && used[layer]! + shelf.height > height) layer++;
      if (layer === layers) used[layers++] = 0;
      if (write)
        for (const cell of shelf.cells) {
          cell.y = used[layer]!;
          cell.layer = layer;
        }
      used[layer]! += shelf.height + RIM * 2;
    }
    return Math.max(layers, 1);
  }
  let height = shelves[0]?.height ?? RIM;
  let layers = stack(height);
  const ceiling = Math.min(limit, width * 2);
  for (let h = height + RIM; h <= ceiling && layers > 1; h += RIM) {
    const count = stack(h);
    if (h * count < height * layers) {
      height = h;
      layers = count;
    }
  }
  stack(height, true);
  return { cells, width, height, layers };
}

/** Uploads one picture per step, so that a phone does not stop for all of them at once. */
export async function uploadSheet(
  gl: WebGL2RenderingContext,
  raw: RawGl,
  pictures: readonly ImageBitmap[],
  { cells, layers, width: sheetWidth, height: sheetHeight }: SheetLayout,
  pause: () => Promise<void>,
): Promise<WebGLTexture> {
  const target = gl.TEXTURE_2D_ARRAY;
  const texture = raw(() => {
    const made = gl.createTexture();
    gl.bindTexture(target, made);
    gl.texStorage3D(target, MIP_LEVELS, gl.SRGB8_ALPHA8, sheetWidth, sheetHeight, layers);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (sheetWidth > 1024) {
      const ext = gl.getExtension('EXT_texture_filter_anisotropic');
      if (ext) {
        const max = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
        gl.texParameterf(target, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, max));
      }
    }
    return made;
  });
  for (const [i, picture] of pictures.entries()) {
    const { layer, x, y, width, height } = cells[i]!;
    raw(() => {
      resetUnpacking(gl);
      gl.bindTexture(target, texture);
      const put = (left: number, top: number, w: number, h: number): void => {
        gl.texSubImage3D(target, 0, left, top, layer, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      };
      // Only upload the edge strips for mipmap padding. A shifted full-size copy sends the
      // same image up to five times, overwriting most of the pixels on the next transfer.
      put(x, y, width, height);
      const rimX = Math.min(RIM, width),
        rimY = Math.min(RIM, height);
      if (x >= rimX) put(x - rimX, y, rimX, height);
      if (y >= rimY) put(x, y - rimY, width, rimY);
      if (x + width + rimX <= sheetWidth) {
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, width - rimX);
        try {
          put(x + width, y, rimX, height);
        } finally {
          gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
        }
      }
      if (y + height + rimY <= sheetHeight) {
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, height - rimY);
        try {
          put(x, y + height, width, rimY);
        } finally {
          gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
        }
      }
    });
    picture.close();
    await pause();
  }
  raw(() => {
    gl.bindTexture(target, texture);
    gl.generateMipmap(target);
  });
  return texture;
}
