import { TREE_NAMES, type Kind } from '../nature/field-guide';
import type { Album } from '../nature/tree-album';
import { make } from './holiday-dom';
import './tree-study.css';

export function albumCard(album: Album): HTMLElement {
  const guide = make('section', 'bell-album');
  const keys = Object.keys(TREE_NAMES) as Kind[];
  const count = keys.filter(id => album[id]).length;
  guide.append(make('h3', '', 'Мій фотоатлас · ' + count + ' / ' + keys.length));
  guide.append(
    make(
      'p',
      '',
      count === keys.length
        ? 'Усі шість дерев знайдено!'
        : 'Підійдіть до дерева, наведіть камеру на стовбур і натисніть G або «Фото». Правильна відповідь додасть знімок до атласу.',
    ),
  );
  const grid = make('div', 'bell-album__grid');
  for (const id of keys) {
    const entry = album[id];
    if (!entry) continue;
    const tile = make('details', '');
    const head = make('summary', '');
    const image = make('img', '');
    image.alt = TREE_NAMES[id];
    image.src = entry.photo;
    head.append(image, make('strong', '', TREE_NAMES[id]));
    tile.append(
      head,
      make(
        'span',
        '',
        `${entry.winter ? 'Зима' : 'Літо'} · ${Math.round(entry.x)}, ${Math.round(entry.z)}`,
      ),
    );
    grid.append(tile);
  }
  guide.append(grid);
  return guide;
}
