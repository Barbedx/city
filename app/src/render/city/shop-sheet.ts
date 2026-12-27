// Blank boards above the awnings of 22_frontage.py. The worker paints this single layer of
// the existing picture array. Map filenames start with atlases/ and can never name it.
export const SHOP_SHEET = '#shop-signs';
// One original 4 × 4 sheet generated with ImageGen, in the same order as the lettering.
export const SHOP_ROOMS = '/assets/things/shop-interiors.webp';
// The upper traits of glass are free. Carry the picture layer here, keeping the usual
// colour, surface and frame parameters for panes of homes on the same piece of mesh.
export const ROOM_TRAIT_BASE = 16;
export const SIGN_COLS = 2;
export const SIGN_ROWS = 8;
export const SIGN_COUNT = SIGN_COLS * SIGN_ROWS;

// Repeat the background past the trim. The colour of the next shop never touches the letters
// even when a mip spans several texels on either side.
export const GUTTER_X = 0.035;
export const GUTTER_Y = 0.14;

export function signUv(design: number, x: number, y: number): readonly [number, number] {
  return [
    ((design % SIGN_COLS) + GUTTER_X + x * (1 - 2 * GUTTER_X)) / SIGN_COLS,
    (Math.floor(design / SIGN_COLS) + GUTTER_Y + y * (1 - 2 * GUTTER_Y)) / SIGN_ROWS,
  ];
}

// Rows of a single pane in wall-coordinates. Homes count upwards from zero. Negative rows
// with this column prefix identify only the panes that were matched to a real shop sign.
export const SHOP_COLUMN = 80;
export const DISPLAY_ROW = -1;
export const ENTRY_ROW = -2;
