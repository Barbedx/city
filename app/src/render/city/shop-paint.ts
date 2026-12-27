// Original Ukrainian letter boards for the shop fronts. Draw once, off the main thread.
// All sizes below are in the sign maker's 720 by 120 drawing, before fitting the array layer.
import { SIGN_COLS, SIGN_COUNT, SIGN_ROWS, signUv } from './shop-sheet';

interface Sign {
  name: string;
  board: string;
  ink: string;
  trim: string;
  // An emblem in a 64 by 64 square.
  path: string;
  face: 'roman' | 'italic' | 'grotesque' | 'bold';
}

const catalogue: readonly Sign[] = [
  {
    name: 'ОПТИКА',
    board: '#134579',
    ink: '#fcfaf2',
    trim: '#fec13f',
    face: 'grotesque',
    path: 'M4 28a12 12 0 1 1 24 0a12 12 0 1 1-24 0 M36 28a12 12 0 1 1 24 0a12 12 0 1 1-24 0 M28 27q4-5 8 0 M5 23l6-10h5 M59 23l-6-10h-5 M16 50h32',
  },
  {
    name: 'Книгарня',
    board: '#762735',
    ink: '#fff4cd',
    trim: '#e4ba75',
    face: 'roman',
    path: 'M5 13q14-3 27 7q13-10 27-7v36q-14-2-27 6q-13-8-27-6Z M32 21v34 M13 24l11 3 M13 33l11 3 M41 27l11-3 M41 36l11-3',
  },
  {
    name: 'Квіти',
    board: '#f7e9d4',
    ink: '#9d183f',
    trim: '#b62a4a',
    face: 'italic',
    path: 'M31 43Q4 34 10 9Q29 14 32 31Q34 14 54 9Q59 34 31 43L31 59 M31 58Q12 58 7 44Q19 43 31 58 M22 13L32 5L42 13',
  },
  {
    name: 'КАНЦТОВАРИ',
    board: '#f7f4de',
    ink: '#132d61',
    trim: '#1c538e',
    face: 'bold',
    path: 'M8 55L13 37L46 4L59 17L26 50Z M13 37L26 50 M41 9L54 22 M35 56H58',
  },
  {
    name: 'ВЗУТТЯ',
    board: '#a6231d',
    ink: '#fff7df',
    trim: '#ffce5c',
    face: 'bold',
    path: 'M6 45Q13 39 20 18L33 15Q35 32 57 38L59 47Q37 55 6 51Z M8 44Q32 48 56 41 M33 24l-6 4 M39 30l-6 4',
  },
  {
    name: 'Ательє',
    board: '#164939',
    ink: '#fff5d7',
    trim: '#e7c985',
    face: 'italic',
    path: 'M6 46a10 10 0 1 1 20 0a10 10 0 1 1-20 0 M38 46a10 10 0 1 1 20 0a10 10 0 1 1-20 0 M23 38l31-30 M41 38L10 8',
  },
  {
    name: 'ПОСУД',
    board: '#e7eddb',
    ink: '#135f57',
    trim: '#167464',
    face: 'roman',
    path: 'M5 24h40v7q-1 18-19 18Q7 49 5 24 M45 26q22-3 12 10l-15 4 M7 54h43 M19 15l-2-7 M29 15l-2-7',
  },
  {
    name: 'ФОТО',
    board: '#204572',
    ink: '#ffcf54',
    trim: '#fbf7eb',
    face: 'bold',
    path: 'M6 19H19L24 12H40L45 19H58V52H6Z M20 34a12 12 0 1 1 24 0a12 12 0 1 1-24 0 M47 25h4',
  },
  {
    name: 'Світло',
    board: '#173851',
    ink: '#fff3ce',
    trim: '#ffbe25',
    face: 'italic',
    path: 'M24 44C24 36 15 32 15 23a17 17 0 1 1 34 0c0 9-9 13-9 21Z M25 51h14 M29 58h6 M32 42V28L26 23 M32 28l6-5 M5 23H2 M59 23h3',
  },
  {
    name: 'МЕБЛІ',
    board: '#e6ae50',
    ink: '#341d18',
    trim: '#563021',
    face: 'bold',
    path: 'M13 28V18Q13 10 21 10H43Q51 10 51 18V28 M6 29H18V39H46V29H58V50H6Z M13 50V56 M51 50V56',
  },
  {
    name: 'Тканини',
    board: '#593365',
    ink: '#fff2d9',
    trim: '#edbfcc',
    face: 'italic',
    path: 'M15 10H47V16H15Z M15 48H47V54H15Z M20 16V48 M42 16V48 M20 29L42 21 M20 38L42 30 M42 39Q52 35 56 44',
  },
  {
    name: 'МАЙСТЕРНЯ',
    board: '#383e45',
    ink: '#ffcc56',
    trim: '#f8e7c6',
    face: 'bold',
    path: 'M38 32L16 55Q7 61 5 50L28 26Q26 6 46 6L36 17L46 27L57 15Q59 35 38 32Z',
  },
  {
    name: 'ЗООТОВАРИ',
    board: '#1e6059',
    ink: '#fff9df',
    trim: '#b9d972',
    face: 'grotesque',
    path: 'M12 48Q15 37 32 29Q49 37 52 48Q51 59 32 53Q13 59 12 48 M5 28a4 6 0 1 1 8 0a4 6 0 1 1-8 0 M19 16a4 6 0 1 1 8 0a4 6 0 1 1-8 0 M37 16a4 6 0 1 1 8 0a4 6 0 1 1-8 0 M51 28a4 6 0 1 1 8 0a4 6 0 1 1-8 0',
  },
  {
    name: 'Годинники',
    board: '#242531',
    ink: '#ffeabd',
    trim: '#dcac5d',
    face: 'roman',
    path: 'M7 32a25 25 0 1 1 50 0a25 25 0 1 1-50 0 M32 18V32L44 38 M32 8v3 M8 32h3 M32 53v3 M53 32h3',
  },
  {
    name: 'ОДЯГ',
    board: '#efe7db',
    ink: '#292e48',
    trim: '#614865',
    face: 'grotesque',
    path: 'M25 17a7 7 0 1 1 9 7q-2 0-2 6L5 46Q2 51 8 51H56Q62 51 59 46L32 30',
  },
  {
    name: 'ТЕХНІКА',
    board: '#b72f27',
    ink: '#fff9f2',
    trim: '#ffbf52',
    face: 'bold',
    path: 'M22 6v13 M42 6v13 M13 19h38v8Q51 42 32 45Q13 42 13 27Z M32 45V54Q32 60 16 58 M24 28h16',
  },
];

const WIDTH = 720;
const HEIGHT = 120;
const FONT = {
  roman: 'bold 82px Georgia, serif',
  italic: 'italic bold 94px Georgia, serif',
  grotesque: 'bold 86px Arial, sans-serif',
  bold: '900 90px "Arial Black", Arial, sans-serif',
};

function draw(ctx: OffscreenCanvasRenderingContext2D, sign: Sign, index: number): void {
  const { board, ink, trim, face, path, name } = sign;
  ctx.fillStyle = board;
  ctx.fillRect(-60, -32, WIDTH + 120, HEIGHT + 64);
  const right = index % 3 === 1;
  const emblem = right ? WIDTH - 75 : 75;
  ctx.fillStyle = trim;
  ctx.strokeStyle = trim;
  if (face === 'bold') {
    ctx.fillRect(0, HEIGHT - 9, WIDTH, 7);
    ctx.fillRect(right ? WIDTH - 17 : 5, 0, 12, HEIGHT);
  } else if (face === 'roman' || face === 'italic') {
    ctx.lineWidth = face === 'roman' ? 3 : 2;
    ctx.strokeRect(10, 8, WIDTH - 20, HEIGHT - 16);
    if (face === 'roman') ctx.strokeRect(16, 14, WIDTH - 32, HEIGHT - 28);
  } else {
    ctx.fillRect(emblem + (right ? -53 : 53), 21, 4, 78);
  }
  ctx.save();
  ctx.translate(emblem - 40, 20);
  ctx.scale(1.25, 1.25);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.stroke(new Path2D(path));
  ctx.restore();

  ctx.save();
  ctx.font = FONT[face];
  if (face !== 'italic') ctx.letterSpacing = name.length < 7 ? '10px' : '2px';
  const metrics = ctx.measureText(name);
  const top = metrics.actualBoundingBoxAscent,
    bottom = metrics.actualBoundingBoxDescent;
  ctx.translate(WIDTH / 2 + (right ? -56 : 56), HEIGHT / 2 - (face === 'bold' ? 3 : 0));
  ctx.scale(Math.min(1.3, 528 / metrics.width), Math.min(1.15, 78 / (top + bottom)));
  ctx.textAlign = 'center';
  const baseline = (top - bottom) / 2;
  ctx.fillStyle = '#2017136e';
  ctx.fillText(name, 2, baseline + 3);
  ctx.fillStyle = ink;
  ctx.fillText(name, 0, baseline);
  ctx.restore();

  // Folded edges, a vinyl face and a narrow shadow under the raised top lip.
  const finish = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  for (const [at, colour] of [
    [0, '#fff9d5ad'],
    [0.018, '#161517df'],
    [0.065, '#19152229'],
    [0.26, '#ffffff0b'],
    [0.85, '#16162609'],
    [0.97, '#fff8e82e'],
    [1, '#000000b0'],
  ] as const)
    finish.addColorStop(at, colour);
  ctx.fillStyle = finish;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

/** The texture uploader can keep the full sheet compressed like any other city picture. */
export function paintShops(side: number): ImageBitmap {
  if (catalogue.length !== SIGN_COUNT) throw new Error('Wrong number of shop signs');
  const canvas = new OffscreenCanvas(side, side);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas in the worker');
  catalogue.forEach((sign, index) => {
    const [x, y] = signUv(index, 0, 0),
      [end, bottom] = signUv(index, 1, 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      (Math.floor(index % SIGN_COLS) * side) / SIGN_COLS,
      (Math.floor(index / SIGN_COLS) * side) / SIGN_ROWS,
      side / SIGN_COLS,
      side / SIGN_ROWS,
    );
    ctx.clip();
    ctx.translate(x * side, y * side);
    ctx.scale(((end - x) * side) / WIDTH, ((bottom - y) * side) / HEIGHT);
    draw(ctx, sign, index);
    ctx.restore();
  });
  return canvas.transferToImageBitmap();
}
