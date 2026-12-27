// The one menu of the game: links to the modes beside the settings. The start screen opens it
// with its gear, the game with Escape or the ☰ button. No engine import may get in here.
import '../city-button.css';
import './dashboard.css';
import type { CityMode } from '../../app/params';
import { element } from './controls';
import type { Section } from './sections';
import { glyph, type MenuIcon } from './icons';
import { createMenuSearch } from './search';

/** The free flight (`/fly`) is left out on purpose: it is a secret address, players fly the helicopter. */
export const MODE_TITLES: ReadonlyArray<readonly [CityMode, string]> = [
  // The editor (`/build`) and the free flight (`/fly`) are secret addresses.
  ['drive', 'Грати'],
];

export interface DashboardOptions {
  title: string;
  /** Text of the button that closes the menu. */
  resume: string;
  /** The mode being played; null on the start screen. */
  mode: CityMode | null;
  href(mode: CityMode): string;
  sections: readonly Section[];
  /** Shown under the settings (map credits). */
  footer?: HTMLElement;
  onOpenChange?(open: boolean): void;
}

export interface Dashboard {
  open(section?: string): void;
  close(): void;
  /** Clears a search before leaving the dashboard. */
  back(): void;
  readonly isOpen: boolean;
  /** Re-reads every value. */
  update(): void;
  dispose(): void;
}

const FOCUSABLE =
  'a[href], button:not([disabled], [tabindex="-1"]), input:enabled, select:enabled, summary';

export function createDashboard(options: DashboardOptions): Dashboard {
  const dialog = element('dialog', 'dash');
  dialog.id = 'bell-dashboard';
  dialog.setAttribute('aria-labelledby', 'bell-dashboard-title');
  const title = element('h2', 'dash__title', options.title);
  title.id = 'bell-dashboard-title';

  const header = element('header', 'dash__header');
  const nav = element('nav', 'dash__modes');
  nav.setAttribute('aria-label', 'Режими гри');
  const resume = element('button', 'city-button city-button--on', options.resume);
  resume.type = 'button';
  resume.autofocus = true;
  resume.id = 'bell-dashboard-resume';
  resume.addEventListener('click', () => dialog.close());
  resume.prepend(glyph(options.mode ? 'play' : 'done'));
  nav.append(resume);
  const links = new Map<CityMode, HTMLAnchorElement>();
  for (const [mode, text] of MODE_TITLES) {
    // Already playing: a link to the same mode says nothing.
    if (mode === options.mode && mode === 'drive') continue;
    const link = element('a', 'city-button', text);
    link.prepend(glyph('play'));
    link.dataset.mode = mode;
    if (mode === options.mode) link.setAttribute('aria-current', 'page');
    links.set(mode, link);
    nav.append(link);
  }
  if (options.mode) {
    const home = element('a', 'city-button', 'Головне меню');
    home.href = '/';
    home.prepend(glyph('home'));
    nav.append(home);
  }

  const sheet = element('section', 'dash__sheet');
  const tabs = element('div', 'dash__tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Розділи');
  const topTabs = matchMedia('(max-width: 675px) and (min-height: 501px), (max-width: 539px)');
  const orient = () =>
    tabs.setAttribute('aria-orientation', topTabs.matches ? 'horizontal' : 'vertical');
  topTabs.addEventListener('change', orient);
  orient();
  const search = createMenuSearch(() => filter());
  sheet.append(tabs, search.empty);
  const panes = options.sections.map(section => {
    const tab = element('button', 'dash__tab', section.title);
    tab.prepend(glyph(section.id as MenuIcon));
    tab.type = 'button';
    tab.id = `bell-tab-${section.id}`;
    tab.setAttribute('role', 'tab');
    const pane = element('div', 'dash__pane');
    pane.id = 'bell-pane-' + section.id;
    tab.setAttribute('aria-controls', pane.id);
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-labelledby', tab.id);
    pane.append(...section.rows.map(row => row.element));
    tab.addEventListener('click', () => select(section.id));
    tabs.append(tab);
    sheet.append(pane);
    return { section, tab, pane };
  });
  let selected = panes[0]!.section.id;
  const select = (id: string) => {
    const next =
      panes.find(p => p.section.id === id && !p.tab.hidden) ?? panes.find(p => !p.tab.hidden);
    if (next) selected = next.section.id;
    for (const { tab, pane } of panes) {
      const active = tab === next?.tab;
      if (tab.getAttribute('aria-selected') === String(active)) continue;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      pane.hidden = !active;
    }
    return next;
  };
  const filter = () => {
    const before = selected;
    search.filter(panes);
    const active = select(selected);
    if (dialog.open && before !== selected)
      active?.tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  header.append(title, search.box, nav);
  dialog.append(header, sheet);
  if (options.footer) dialog.append(options.footer);
  document.body.append(dialog);

  const update = (): void => {
    for (const [mode, link] of links) link.href = options.href(mode);
    for (const { section } of panes) for (const row of section.rows) row.sync();
    filter();
  };
  const back = () => {
    if (search.input.value) {
      search.reset();
      search.input.focus();
    } else dialog.close();
  };
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    back();
  });

  // One tab stop per tab list. The arrow keys skip unavailable and filtered
  // tabs. Native editing keys, including slider up/down, belong to their input.
  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const target = event.target as HTMLElement;
    if (target.matches('input:not([type=checkbox]), select, textarea, [contenteditable]')) return;
    if (event.code === 'Slash' && !event.shiftKey) {
      event.preventDefault();
      search.input.focus();
      return;
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (target.matches('[role=tab]')) {
      const visible = panes.filter(p => !p.tab.hidden);
      const current = visible.findIndex(p => p.tab === target);
      const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : step;
      const at =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? visible.length - 1
            : delta
              ? (current + delta + visible.length) % visible.length
              : -1;
      const next = visible[at];
      if (!next) return;
      event.preventDefault();
      select(next.section.id)?.tab.focus();
      return;
    }
    if (!step) return;
    event.preventDefault();
    const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      item => item.offsetParent !== null,
    );
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + step + items.length) % items.length]?.focus();
  });
  // Every way out ends here: the button, a click beside the sheet, Escape, the Back button.
  dialog.addEventListener('close', () => {
    // Space in the game must not press the button that opened the menu.
    if (search.input.value) search.reset();
    if (options.mode) (document.activeElement as HTMLElement | null)?.blur();
    options.onOpenChange?.(false);
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });

  return {
    get isOpen() {
      return dialog.open;
    },
    open(section) {
      if (section) {
        if (search.input.value) search.reset();
        selected = section;
        if (dialog.open) select(section);
      }
      if (dialog.open) return;
      update();
      dialog.showModal();
      tabs
        .querySelector('[aria-selected=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      resume.focus({ preventScroll: true });
      options.onOpenChange?.(true);
    },
    close: () => dialog.close(),
    update,
    back,
    dispose() {
      topTabs.removeEventListener('change', orient);
      dialog.remove();
    },
  };
}
