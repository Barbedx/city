// Six panels in one cell of the existing car texture array, with enough
// resolution on small devices for the scales behind the needles.
import { DIAL_LIMIT_KMH } from '../../drive/engine-speed';

export const PANEL_COLUMNS = 3;
export const PANEL_ROWS = 2;
export const DIAL_START = Math.PI * 0.77;
export const DIAL_TRAVEL = Math.PI * 1.46;
export const DIAL_MAX_RPM = 8000;
// Distance per painted pixel after insetting the panel UVs.
export const CLUSTER_WIDTH_M = 0.285;
export const TICK_M = CLUSTER_WIDTH_M / (256 * 0.98);
export const STRIP_LIMIT_KMH = 160;
const PAPER = '#e8e4d7';
const INK = '#1a2025';
type Pen = OffscreenCanvasRenderingContext2D;

function label(p: Pen, txt: string, x: number, y: number, px: number, ink = PAPER) {
  p.fillStyle = ink;
  p.font = '600 ' + px + 'px Arial, sans-serif';
  p.fillText(txt, x, y);
}
function dial(p: Pen, x: number, max: number, step: number, unit?: string) {
  p.save();
  p.translate(x, 54);
  for (const [r, fill] of [
    [49, '#555b64'],
    [47, '#b4b8b9'],
    [45, '#13181e'],
  ] as const) {
    p.fillStyle = fill;
    p.beginPath();
    p.arc(0, 0, r, 0, Math.PI * 2);
    p.fill();
  }
  for (let i = 0; i <= max; i += step / 4) {
    const a = DIAL_START + (DIAL_TRAVEL * i) / max,
      s = Math.sin(a),
      c = Math.cos(a);
    const bold = i % step === 0;
    p.strokeStyle = i > 0.8 * max && max < 10 ? '#f2663b' : PAPER;
    p.lineWidth = bold ? 1.8 : 1;
    p.beginPath();
    p.moveTo(43 * c, 43 * s);
    p.lineTo((bold ? 36 : 40) * c, (bold ? 36 : 40) * s);
    p.stroke();
    if (bold) label(p, String(i), 29 * c, 29 * s, 8);
  }
  label(p, unit ?? (max < 10 ? '×1000' : 'км/год'), 0, 17, 7);
  p.restore();
}
function cluster(p: Pen, ev = false) {
  if (ev) dial(p, 57, 100, 20, 'ТЯГА %');
  else dial(p, 57, DIAL_MAX_RPM / 1000, 1);
  dial(p, 199, DIAL_LIMIT_KMH, 20);
  p.fillStyle = '#192e3c';
  p.fillRect(108, 20, 40, 67);
  for (let i = 0; i < 3; i++) label(p, 'RND'[i]!, 116 + 12 * i, 33, 12);
  label(p, 'ОХТИРКА', 128, 71, 7, '#c9efeb');
  p.fillStyle = '#73ccd6';
  p.fillRect(112, 51, 32, 2);
}
function strip(p: Pen) {
  p.fillStyle = '#888b87';
  p.fillRect(7, 10, 242, 88);
  p.fillStyle = '#e2d9bf';
  p.fillRect(11, 14, 234, 80);
  p.fillStyle = '#30251f';
  p.fillRect(32, 23, 192, 50);
  for (let i = 0; i <= 16; i++) {
    const x = 42 + i * 10.75;
    p.fillStyle = PAPER;
    p.fillRect(x - 1, 24, 1.5, i % 2 ? 7 : 13);
    if (i % 2 === 0) label(p, String(i * 10), x, 48, 11);
  }
  label(p, 'км/год', 125, 62, 8);
  for (let k = 0; k < 8; k++) {
    p.fillStyle = ['#354a42', '#865238', '#273439'][k % 3]!;
    p.fillRect(44 + 22 * k, 80, 15, 7);
  }
}
function radio(p: Pen) {
  p.fillStyle = '#495158';
  p.fillRect(7, 7, 242, 94);
  p.fillStyle = '#101619';
  p.fillRect(10, 10, 236, 88);
  p.fillStyle = '#13262f';
  p.fillRect(42, 19, 172, 49);
  label(p, 'FM', 62, 32, 12, '#72bfc7');
  label(p, '103.7', 132, 41, 31);
  label(p, 'МГц', 190, 53, 10);
  for (let i = 0; i < 6; i++) label(p, String(i + 1), 56 + 29 * i, 83, 12);
  for (const x of [25, 231]) {
    p.fillStyle = '#939c9e';
    p.beginPath();
    p.arc(x, 69, 12, 0, 7);
    p.fill();
    p.fillStyle = INK;
    p.beginPath();
    p.arc(x, 69, 10, 0, 7);
    p.fill();
  }
}
function electric(p: Pen) {
  const color = '#82e4f0';
  for (let i = 0; i < 4; i++) {
    p.fillStyle = i === 3 ? '#344e5d' : '#233943';
    p.fillRect(10, 42 + i * 12, 236, 1);
  }
  p.fillStyle = '#454f5e';
  p.beginPath();
  p.moveTo(61, 101);
  p.lineTo(107, 31);
  p.lineTo(149, 31);
  p.lineTo(195, 101);
  p.fill();
  for (const x of [-1, 1]) {
    p.strokeStyle = color;
    p.lineWidth = 2;
    p.beginPath();
    p.moveTo(128 + 17 * x, 30);
    p.lineTo(128 + 55 * x, 101);
    p.stroke();
  }
  label(p, 'ГОТОВО', 128, 18, 14, color);
  label(p, 'EV', 31, 28, 17);
  p.fillStyle = '#6ecf9e';
  p.fillRect(16, 87, 39, 5);
}
function cloth(p: Pen) {
  // Dashed piping and a subdued herringbone weave; the seat supplies the dye.
  p.fillStyle = '#eeeeee';
  p.fillRect(0, 0, 256, 108);
  p.strokeStyle = '#cbcbcb';
  p.lineWidth = 1;
  p.beginPath();
  for (let y = -6; y < 112; y += 4)
    for (let x = 0; x <= 256; x += 6) {
      p.moveTo(x, y);
      p.lineTo(x + 3, y + 1.5);
      p.lineTo(x + 6, y);
    }
  p.stroke();
  for (const x of [14, 242]) {
    p.fillStyle = '#b8b8b8';
    p.fillRect(x - 2, 0, 4, 108);
    p.fillStyle = '#ffffff';
    for (let y = 2; y < 108; y += 4) p.fillRect(x - 1, y, 2, 2);
  }
  for (const x of [43, 77, 111, 145, 179, 213]) {
    p.fillStyle = '#d3d3d3';
    p.fillRect(x - 1, 0, 2, 108);
    p.fillStyle = '#fcfcfc';
    p.fillRect(x + 1, 0, 1, 108);
  }
}
const PANELS = [cluster, strip, radio, electric, (p: Pen) => cluster(p, true), cloth];
export function instrumentSize(side: number) {
  const cell = Math.min(Math.floor(side / PANEL_COLUMNS), side > 1024 ? 320 : 256);
  return { width: cell * PANEL_COLUMNS, height: Math.ceil((cell * 108) / 256) * PANEL_ROWS };
}

export function drawInstruments(side: number) {
  const { width, height } = instrumentSize(side);
  const canvas = new OffscreenCanvas(width, height);
  const p = canvas.getContext('2d')!;
  p.textBaseline = 'middle';
  p.textAlign = 'center';
  p.scale(width / PANEL_COLUMNS / 256, height / PANEL_ROWS / 108);
  PANELS.forEach((paint, i) => {
    p.save();
    p.translate((i % PANEL_COLUMNS) * 256, Math.floor(i / PANEL_COLUMNS) * 108);
    p.fillStyle = '#11161b';
    p.fillRect(0, 0, 256, 108);
    paint(p);
    p.restore();
  });
  return canvas.transferToImageBitmap();
}
