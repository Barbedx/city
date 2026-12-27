// The same rows serve search and normal navigation. Keep hidden settings and
// diagnostics hidden even when a query matches their label.
import { element } from './controls';
import { glyph } from './icons';
import type { Section } from './sections';

export interface TabView {
  section: Section;
  tab: HTMLButtonElement;
  pane: HTMLDivElement;
}

function plain(text: string) {
  return text.toLocaleLowerCase('uk').replaceAll(/[’'ʼ]/g, '').trim();
}

export function matches(terms: string, label: string) {
  const text = plain(label);
  return plain(terms)
    .split(/\s+/)
    .every(word => text.includes(word));
}

export function createMenuSearch(changed: () => void) {
  const box = element('div', 'dash__search');
  const input = element('input', '');
  input.type = 'search';
  input.autocomplete = 'off';
  input.placeholder = 'Пошук';
  input.setAttribute('aria-label', 'Пошук у меню');
  const clear = element('button', '');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Очистити пошук');
  clear.append(glyph('clear'));
  box.append(glyph('search'), input, clear);
  const empty = element('div', 'dash__empty', 'Нічого не знайдено. Спробуйте іншу назву.');
  empty.setAttribute('role', 'status');
  const reset = () => {
    input.value = '';
    changed();
  };
  clear.addEventListener('click', () => {
    reset();
    input.focus();
  });
  input.addEventListener('input', changed);
  return {
    box,
    input,
    empty,
    reset,
    filter(items: TabView[]) {
      clear.hidden = !input.value;
      const text = input.value.trim();
      for (const { tab, section } of items) {
        let any = false;
        for (const { element: row } of section.rows) {
          const show = !text || matches(text, section.title + ' ' + row.textContent);
          row.toggleAttribute('data-filtered', !show);
          if (show && !row.hidden) any = true;
        }
        tab.hidden = section.available?.() === false || (!!text && !any);
      }
      empty.hidden = items.some(item => !item.tab.hidden);
    },
  };
}
