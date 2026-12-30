import type { Scene } from '@babylonjs/core/scene';
import { Blueprint } from './blueprint';
import type { CameraController } from './camera-controller';
import { rectQuad } from './geometry';
import { button, el } from './hud-widgets';
import {
  cellKind,
  CELL_M,
  inventoryColours as colours,
  inventoryLabels as labels,
  type Cell,
  type Inventory,
  type Evidence,
} from './inventory';
import type { HeightAt } from './paint-layers';
import type { Ink } from './plan-ink';
import { bounds, insidePolygon } from './polygon';

const FOCUS_M = 125;
const MAX_RADIUS_CELLS = 48;
const statuses = {
  matched: 'Збіг',
  missing: 'Не знайдено',
  different: 'Відмінність',
  ambiguous: 'Неоднозначно',
  'package-only': 'Лише у пакеті',
};
function paint(ink: Ink, r: Evidence, selected: boolean) {
  const colour = colours[r.origin];
  if (r.shape === 'point') {
    if (selected) ink.dot(r.points[0]!, 3, '#ffffff');
    ink.dot(r.points[0]!, 2.1, '#142330');
    ink.dot(r.points[0]!, 1.7, colour);
  } else {
    const area = r.shape === 'area';
    if (area && r.origin === 'excluded') ink.shade(r.points, colour, 0.84);
    if (selected) ink.path(r.points, 2.2, '#ffffff', 1, area);
    ink.path(r.points, 1.1, colour, 1, area);
  }
}

export class InventoryOverlay {
  private readonly overlay: Blueprint;
  private readonly cells = new Map<string, Cell>();
  private readonly details = el('div', 'bell-inventory__details');
  private readonly results = el('div', 'bell-inventory__results');
  private report?: Inventory;
  private request = 0;
  private last = '';
  private selected?: Evidence;
  constructor(
    scene: Scene,
    height: HeightAt,
    private camera: CameraController,
    private host: HTMLElement,
    private world?: string,
  ) {
    this.overlay = new Blueprint(scene, height, 'edit/inventory', 12);
  }
  async toggle(on: boolean) {
    const token = ++this.request;
    this.reset();
    if (!on) return;
    this.host.textContent = 'Читаємо локальний реєстр…';
    const data: Inventory | null = await fetch('/__map-inventory.json', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);
    if (token !== this.request) return;
    if (
      data?.version !== 1 ||
      !this.world ||
      data.world !== this.world ||
      !Array.isArray(data.cells) ||
      !Array.isArray(data.records)
    ) {
      this.host.textContent =
        'Немає звіту для цієї мапи. Виконайте bun run map:inventory й увімкніть шар ще раз.';
      return;
    }
    this.report = data;
    for (const c of data.cells) this.cells.set(`${c[0]},${c[1]}`, c);
    this.panel(data);
    this.update();
  }
  private panel(data: Inventory) {
    const legend = el('div', 'bell-inventory__legend');
    for (const k of Object.keys(labels) as (keyof typeof labels)[]) {
      const item = el('span', '', labels[k]);
      item.style.setProperty('--ink', colours[k]);
      legend.append(item);
    }
    const search = el('input', 'bell-inventory__search');
    search.placeholder = 'ID, файл або #169';
    search.setAttribute('aria-label', 'Пошук внеску');
    search.type = 'search';
    const filter = () => {
      const q = search.value.trim().toLowerCase();
      this.results.replaceChildren();
      if (!q) return;
      const hits = data.records.filter(r =>
        q.startsWith('#')
          ? data.sources[r.source]?.prs.includes(Number(q.slice(1)))
          : `${r.id} ${r.group ?? ''} ${r.source}`.toLowerCase().includes(q),
      );
      this.results.append(
        el(
          'div',
          '',
          `Знайдено: ${hits.length}${q.startsWith('#') ? ' · за історією файлів' : ''}`,
        ),
      );
      for (const r of hits) this.results.append(this.link(r));
    };
    search.addEventListener('input', filter);
    this.host.replaceChildren(
      el('strong', '', `Джерела · ${data.records.length}`),
      legend,
      search,
      this.results,
      this.details,
    );
  }
  private link(r: Evidence) {
    const node = button(
      r.id,
      () => {
        this.selected = r;
        const i = this.report!.records.indexOf(r);
        const box = bounds(r.points);
        const width = Math.max(box.maxX - box.minX, box.maxZ - box.minZ);
        let [x, z] = r.points[0]!;
        if (r.shape === 'area') {
          const mid = [(box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2] as const;
          if (insidePolygon(mid, r.points)) [x, z] = mid;
          else {
            // For concave zones, prefer the closest occupied cell inside the boundary.
            let best = Infinity;
            for (const c of this.cells.values()) {
              if (!c[5].includes(i)) continue;
              const p = [(c[0] + 0.5) * CELL_M, (c[1] + 0.5) * CELL_M] as const;
              const distance = Math.hypot(p[0] - mid[0], p[1] - mid[1]);
              if (distance < best && insidePolygon(p, r.points)) {
                [x, z] = p;
                best = distance;
              }
            }
          }
        }
        this.last = '';
        this.camera.focus(x, z, r.shape === 'area' ? Math.max(FOCUS_M, width) : FOCUS_M);
        this.update();
        this.details.scrollIntoView({ block: 'nearest' });
      },
      r.source,
    );
    node.style.setProperty('--ink', colours[r.origin]);
    node.disabled = !r.points.length;
    if (node.disabled) node.textContent += ' · без координат';
    return node;
  }
  update() {
    const report = this.report;
    if (!report) return;
    const { x, z } = this.camera.rts.target;
    const cx = Math.floor(x / CELL_M),
      cz = Math.floor(z / CELL_M);
    const d = Math.min(MAX_RADIUS_CELLS, Math.ceil((this.camera.radius * 2) / CELL_M) + 2);
    const key = `${cx},${cz}`;
    const view = `${key}/${d}`;
    if (view === this.last) return;
    this.last = view;
    const center = this.cells.get(key);
    const refs = (center?.[5] ?? []).map(i => report.records[i]!);
    if (this.selected && !refs.includes(this.selected)) this.selected = undefined;
    this.describe(report, center, refs);
    this.overlay.draw(undefined, ink => {
      const visible = new Set<number>();
      for (let i = cx - d; i <= cx + d; i++)
        for (let j = cz - d; j <= cz + d; j++) {
          const c = this.cells.get(`${i},${j}`);
          if (!c) continue;
          const size = CELL_M - 0.5;
          const square = rectQuad((i + 0.5) * CELL_M, (j + 0.5) * CELL_M, 0, size, size);
          ink.fan(square, colours[cellKind(c, report.records)], c[5].length ? 0.34 : 0.19);
          for (const ref of c[5]) visible.add(ref);
          if (c === center) ink.path(square, 0.45, '#ffffff', 1, true);
        }
      for (const i of visible) {
        const r = report.records[i]!;
        paint(ink, r, r === this.selected);
      }
    });
  }
  private describe(report: Inventory, c: Cell | undefined, refs: Evidence[]) {
    const host = this.details;
    host.replaceChildren(el('strong', '', `У центрі · ${CELL_M} × ${CELL_M} м`));
    if (!c) {
      host.append('Немає спостережень');
      return;
    }
    host.append(el('div', '', `Генерація: ${c[2]} · Геодані: ${c[3]} · Невідомі: ${c[4]}`));
    const r = this.selected ?? refs[0];
    if (!r) return;
    const history = report.sources[r.source]!;
    host.append(
      el('div', '', labels[r.origin] + (r.status ? ` · ${statuses[r.status]}` : '')),
      el('strong', '', r.id),
      el('code', '', r.source),
    );
    const pr = history.prs.map(n => `#${n}`).join(', ');
    if (pr) host.append(el('div', '', `PR файлу: ${pr}`));
    const list = el('div', 'bell-inventory__results');
    for (const item of refs) list.append(this.link(item));
    host.append(list);
  }
  private reset() {
    this.report = undefined;
    this.last = '';
    this.selected = undefined;
    this.cells.clear();
    this.results.replaceChildren();
    this.details.replaceChildren();
    this.overlay.dispose();
    this.host.replaceChildren();
  }
  dispose() {
    this.request++;
    this.reset();
  }
}
