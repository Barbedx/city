import type { Kind } from '../nature/field-guide';
import { specimen } from '../nature/specimen';
import { button, make } from './holiday-dom';

const BARK: Record<Kind, number> = { pine: 1, spruce: 1, larch: 0, birch: 2, oak: 0, willow: 0 };
const CLUE: Record<Kind, string> = {
  pine: 'Довгі голки ростуть парами.',
  spruce: 'Короткі голки ростуть поодинці, шишки звисають.',
  larch: 'Хвоя в пучках опадає на зиму, шишки дивляться вгору.',
  birch: 'Трикутні листки із зубчиками, довгі сережки.',
  oak: 'Лопатеві листки й жолудь у чашечці-плюсці.',
  willow: 'Вузькі листки на довгих гнучких пагонах.',
};

/** The branch is drawn only on opening or moving it. No second WebGL context or animation loop. */
function branch(id: Kind, view: HTMLElement) {
  const canvas = make('canvas', '');
  canvas.width = 800;
  canvas.height = 400;
  canvas.setAttribute('aria-label', CLUE[id]);
  const pen = canvas.getContext('2d')!;
  const parts = specimen(id);
  let yaw = 0,
    pitch = 0.1,
    zoom = 1;
  function draw() {
    const sx = Math.sin(pitch),
      cx = Math.cos(pitch),
      sy = Math.sin(yaw),
      cy = Math.cos(yaw);
    const faces = parts.map(({ path, color, stroke }) => {
      let depth = 0;
      const points = path.map(([x, y, z]) => {
        const d = z * cx - y * sx;
        depth += (d * cy - x * sy) / path.length;
        return { x: x * cy + d * sy, y: -y * cx - z * sx };
      });
      return { depth, points, color, stroke };
    });
    pen.resetTransform();
    pen.clearRect(0, 0, 800, 400);
    pen.translate(400, 200);
    pen.scale(2.1 * zoom, 2.1 * zoom);
    pen.lineCap = 'round';
    for (const { points, color, stroke } of faces.sort((a, b) => a.depth - b.depth)) {
      pen.beginPath();
      for (const p of points) pen.lineTo(p.x, p.y);
      if (stroke) {
        pen.strokeStyle = color;
        pen.lineWidth = stroke;
        pen.stroke();
      } else {
        pen.fillStyle = color;
        pen.fill();
      }
    }
  }
  const controls = make('div', 'bell-study__zoom');
  for (const [label, delta] of [
    ['−', -1],
    ['+', 1],
  ] as const)
    controls.append(
      button(
        label,
        () => {
          zoom = Math.max(0.6, Math.min(2.6, zoom + delta * 0.2));
          draw();
        },
        '',
      ),
    );
  canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    yaw += e.movementX * 0.014;
    pitch += e.movementY * 0.014;
    draw();
  };
  view.replaceChildren(canvas, controls);
  draw();
}

export function treeStudy(id: Kind, photo: string) {
  const root = make('section', 'bell-study');
  const tabs = make('div', 'bell-study__tabs');
  const view = make('div', 'bell-study__view');
  const hint = make('span', 'bell-study__hint');
  function show(at: number) {
    Array.from(tabs.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === at)));
    if (at === 0) {
      branch(id, view);
      hint.textContent = 'Літній зразок · Обертайте гілку пальцем або мишею.';
      return;
    }
    const image = make('img', at === 1 ? 'is-bark' : '');
    image.src =
      at === 1
        ? `/assets/trees/bark-${BARK[id]}.webp`
        : at === 2
          ? `/assets/quests/${id}.webp`
          : photo;
    image.alt = ['', 'Кора', 'Малюнок дерева взимку', 'Мій знімок'][at]!;
    hint.textContent = [
      '',
      'Зразок кори зблизька',
      'Зимові ознаки · Ілюстрація',
      'Ваш знімок збережеться після правильної відповіді.',
    ][at]!;
    view.replaceChildren(image);
  }
  for (const [i, label] of ['Гілка', 'Кора', 'Узимку', 'Мій кадр'].entries())
    tabs.append(button(label, () => show(i)));
  root.append(tabs, view, hint);
  show(0);
  return root;
}
