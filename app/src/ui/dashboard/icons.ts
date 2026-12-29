// The start page is independent of the renderer. Menu glyphs share the same
// stroke width and always sit next to a label or an accessible button name.
const LINES = {
  play: 'M6 4v16l14-8z',
  done: 'm4 12 5 5L20 6',
  home: 'm3 11 9-8 9 8m-16-2v12h5v-6h4v6h5V9',
  friends:
    'M4 20v-1a5 5 0 0 1 5-5h1a5 5 0 0 1 5 5v1m-2-12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM16 5a3.5 3.5 0 0 1 0 6.5m1 3a5 5 0 0 1 4 5',
  game: 'M8 6h8c3 0 4 3 5.3 11 .4 2.8-2.2 3.2-3.6 1.8L15 16H9l-2.7 2.8c-1.4 1.4-4 1-3.6-1.8C4 9 5 6 8 6Zm0 4v4m-2-2h4m5 1h.1m2-2h.1',
  scenarios: 'M4 9h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2ZM4 9 3 5l16-3 1 4L4 9m4-5 3 4m3-5 3 4',
  graphics:
    'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm7 13v4m-4 0h8M6 13l4-4 3 3 2-2 3 3',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12',
  controls:
    'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 4h.1m4 0h.1m4 0h.1m4 0h.1M6 12h.1m4 0h.1m4 0h.1m4 0h.1M8 15h8',
  today:
    'M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4m8-4v4M3 10h18m-13 5 2.5 2.5L16 13',
  more: 'M3 7h3m6 0h9M3 17h9m6 0h3m-9-10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  search: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 5 5',
  clear: 'm6 6 12 12M6 18 18 6',
  next: 'm9 5 7 7-7 7',
  hero: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
  replays: 'M9 4a9 9 0 1 1-5.7 6M4 3v6h5m1 0 5 3-5 3z',
};
export type MenuIcon = keyof typeof LINES;

export function glyph(name: MenuIcon): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('class', 'menu-icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', name === 'play' ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', LINES[name]);
  svg.append(path);
  return svg;
}
