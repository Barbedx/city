// Silent paper-cut shorts on the screen's own texture. Each minute tells another chapter.
import type { CinemaShow } from '../../operations/config';
const { sin, cos, PI } = Math;
const ease = (x: number) => {
  const a = Math.max(0, Math.min(1, x));
  return a * a * (3 - 2 * a);
};

export function animateShort(c: CanvasRenderingContext2D, film: CinemaShow, seconds: number) {
  const river = film.videoId === 'local:river';
  const t = seconds % 60;
  const chapter = Math.floor(seconds / 60);
  const progress = ease((t - 5) / 42);
  const dot = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, 2 * PI);
    c.fill();
  };
  const poly = (color: string, ...points: number[]) => {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
    c.closePath();
    c.fill();
  };
  const sky = c.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, river ? '#291d4f' : '#112957');
  sky.addColorStop(0.7, river ? '#ff9964' : '#65c8cf');
  sky.addColorStop(1, '#ffe89c');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1024, 576);
  for (let i = 0; i < 92; i++) {
    const size = 1.7 + sin(i + t * 3);
    dot((i * 273 + chapter * 71) % 1024, (i * i * 17) % 280, size, size, '#fffbd8');
  }
  const moon = river ? 235 : 830;
  dot(moon, 133, 111, 111, '#ffe5b525');
  dot(moon, 133, 79, 79, '#ffedbb');
  const blink = Math.max(1, 11 - 10 * Math.pow(cos(t * 1.1), 60));
  for (const side of [-1, 1]) {
    dot(moon + side * 22, 127, 5, blink, '#793e43');
    dot(moon + side * 37, 147, 11, 6, '#ffbd8a');
  }
  c.strokeStyle = '#793e43';
  c.lineWidth = 5;
  c.beginPath();
  c.arc(moon, 140, 16, 0.2, PI - 0.2);
  c.stroke();
  for (let i = 0; i < 6; i++) {
    const x = ((i * 261 + t * 14) % 1390) - 170,
      y = 208 + 52 * sin(i * 2);
    for (let j = -2; j <= 2; j++) dot(x + j * 33, y, 45, 37 - 11 * Math.abs(j), '#fff4dd');
  }
  for (let i = 0; i < 14; i++) dot(i * 100 - 50, 427, 153, 87 + 42 * sin(i + chapter), '#26516a');
  for (let i = 0; i < 32; i++) {
    const x = i * 42 - 15,
      y = 352 + 32 * sin(i * 12);
    c.fillStyle = '#172e50';
    c.fillRect(x, y, 39, 170);
    poly('#172e50', x - 4, y, x + 20, y - 24, x + 43, y);
    for (let j = 0; j < 3; j++) {
      c.fillStyle = (j + i) % 3 ? '#ffbf62' : '#315475';
      c.fillRect(x + 6 + j * 10, y + 14, 6, 11);
    }
  }
  if (river) {
    c.fillStyle = '#156a83';
    c.fillRect(0, 405, 1024, 172);
    for (let i = 0; i < 72; i++)
      dot(
        ((i * 139) % 1024) + 12 * sin(t + i),
        417 + ((i * 31) % 152),
        11 + 6 * sin(t + i),
        2,
        '#62c9bf',
      );
    const duck = (x: number, y: number, scale: number) => {
      c.save();
      c.translate(x, y + 6 * sin(3 * t + x * 0.015));
      c.scale(scale, Math.abs(scale));
      dot(0, 9, 60, 5, '#2c4361');
      dot(0, -14, 40, 24, '#ffde68');
      dot(21, -42, 25, 25, '#ffde68');
      dot(45, -37, 14, 6, '#ff832b');
      dot(29, -48, 4, 5, '#252448');
      dot(-10, -15, 21, 13, '#ffab31');
      c.restore();
    };
    const x = 83 + 543 * progress;
    duck(x, 507, 1);
    duck(1100 - 298 * ease((t - 27) / 15), 502, -1.75);
    for (let i = 0; i < chapter; i++)
      duck(1200 - 282 * ease((t - 27) / 15) + 35 * i, 478 + 20 * (i % 2), -0.78);
    const fx = x + 76,
      fy = 359 + 53 * sin(t * 1.5);
    dot(fx, fy, 48, 48, '#fff39055');
    dot(fx, fy, 13, 13, '#fff79a');
    for (const side of [-1, 1]) dot(fx + side * 12, fy - 13, 10, 8 + 6 * sin(17 * t), '#fffbde');
  } else {
    const x = 75 + 697 * progress,
      y = 420 - 207 * progress + 84 * sin(t * 0.47 + chapter) * (1 - progress);
    c.save();
    c.translate(x, y);
    c.rotate(-0.34 + 0.39 * cos(t * 0.47));
    poly('#ffb176', -82, -43, 94, 0, -52, 12);
    poly('#923a53', -52, 12, 94, 0, -37, 43);
    poly('#fff6e6', -28, 24, 94, 0, -85, 0);
    c.restore();
    for (let i = 0; i < 15; i++) {
      const d = ease((t - 44) / 9) * 160;
      dot(810 + d * cos(i * 7), 159 + d * sin(i * 7), 6, 6, '#ffdb61');
    }
  }
  const caption =
    t < 5 ? film.title : t > 50 ? (river ? 'Разом до світанку!' : 'Лист доставлено!') : '';
  if (caption) {
    c.fillStyle = '#152240e0';
    c.fillRect(0, 236, 1024, 107);
    c.textAlign = 'center';
    c.font = 'bold 65px system-ui';
    c.fillStyle = '#ffda7f';
    c.fillText(caption, 512, 309);
  }
}
