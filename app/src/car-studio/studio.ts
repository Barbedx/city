import type { CarCatalogV1, CarEntry } from '../../../packages/cars/src/types';
import { applyStatic, getLang, setText, switchLang, t } from './i18n';
import { mountStudioScene } from './scene';

type StudioEntry = Pick<CarEntry, 'id' | 'dimensionsM' | 'asset'> &
  Partial<Pick<CarEntry, 'name' | 'driving'>>;

const element = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;
const message = element('message');
const model = element<HTMLSelectElement>('model');
const lod = element<HTMLSelectElement>('lod');
const color = element<HTMLInputElement>('color');
const factory = element<HTMLButtonElement>('factory');
const box = element<HTMLInputElement>('box');
const routeBus = (id: string) => id.startsWith('route-bus-');
const nameOf = (car: StudioEntry) => t(car.id, car.name ?? car.id);
const defaultPaint = (car: StudioEntry): string =>
  '#' +
  (car.asset.paintSrgb ?? [0.62, 0.64, 0.66])
    .map(channel =>
      Math.round(channel * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

async function json<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

function specs(car: StudioEntry): void {
  element('title').textContent = nameOf(car);
  const { length, width, height } = car.dimensionsM;
  const d = car.driving;
  const measure = (value: number, unit: string) => value.toLocaleString(getLang()) + ' ' + t(unit);
  const rows = [
    [t('length'), measure(length, 'metre')],
    [t('width'), measure(width, 'metre')],
    [t('height'), measure(height, 'metre')],
    ...(d
      ? [
          [t('mass'), measure(d.mass, 'kilogram')],
          [t('drive'), d.drive.toUpperCase()],
          ['0–' + measure(d.sprint[0], 'kmh'), measure(d.sprint[1], 'second')],
          [t('speed'), measure(d.top, 'kmh')],
        ]
      : []),
  ];
  element('data').replaceChildren(
    ...rows.flatMap(([key, value]) => {
      const label = document.createElement('dt');
      const data = document.createElement('dd');
      label.textContent = key!;
      data.textContent = value!;
      return [label, data];
    }),
  );
  setText(element('spec-note'), routeBus(car.id) ? 'routeBusNote' : 'note');
}

async function boot(): Promise<void> {
  applyStatic();
  const [studio, catalog, buses] = await Promise.all([
    mountStudioScene(document.querySelector('canvas')!),
    json<CarCatalogV1>('/cars/catalog.json'),
    json<StudioEntry[]>('/cars/models/route-buses.json'),
  ]);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) studio.dispose();
  });

  const cars = [...catalog.cars, ...buses].filter(({ id }) => studio.has(id));
  if (!cars.length) throw new Error('No City cars found');
  let selected = cars.find(({ id }) => id === location.hash.slice(1)) ?? cars[0]!;
  let spinning = false;
  const openings = element('openings');
  const door = document.createElement('button');
  openings.replaceChildren(door);
  door.setAttribute('aria-pressed', 'false');

  function paint(value: string): void {
    color.value = value;
    const rgb = Number.parseInt(value.slice(1), 16);
    studio.setPaint((rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255);
    factory.disabled = color.disabled || value === defaultPaint(selected);
    for (const button of element('paints').querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(button.value === value));
  }

  const setOptions = () =>
    model.replaceChildren(...cars.map(car => new Option(nameOf(car), car.id)));
  function display(): void {
    studio.setLevel(lod.selectedIndex);
    studio.setBounds(box.checked);
    const triangles = selected.asset.lod[lod.selectedIndex]?.triangles;
    element('tri').textContent =
      triangles === undefined ? '' : `≈ ${triangles.toLocaleString(getLang())} ${t('triangles')}`;
  }

  function select(car: StudioEntry): void {
    selected = car;
    model.value = car.id;
    studio.show(car.id, car.dimensionsM);
    history.replaceState(null, '', '#' + car.id);
    element('number').textContent =
      `${String(cars.indexOf(car) + 1).padStart(2, '0')} / ${cars.length}`;
    const download = element<HTMLAnchorElement>('download');
    download.href = '/cars/models/' + car.asset.file;
    lod.replaceChildren(
      ...car.asset.lod.map(({ level }) => new Option(`LOD ${level}`, String(level))),
    );
    lod.disabled = car.asset.lod.length <= 1;
    color.disabled = routeBus(car.id) || !car.asset.paintSrgb;
    for (const button of element('paints').querySelectorAll('button'))
      button.disabled = color.disabled;
    paint(defaultPaint(car));
    openings.hidden = !studio.canOpen(car.id);
    setText(door, routeBus(car.id) ? 'passengerDoors' : 'driver');
    door.setAttribute('aria-pressed', 'false');
    specs(car);
    display();
  }

  const selectId = (id: string) => {
    const car = cars.find(entry => entry.id === id);
    if (car) select(car);
  };

  for (const value of ['#b82c20', '#ffab29', '#32705f', '#345d9e', '#252630', '#f3f1e7']) {
    const button = document.createElement('button');
    button.style.background = button.value = value;
    button.setAttribute('aria-label', value);
    button.onclick = () => paint(value);
    element('paints').insertBefore(button, color);
  }
  color.oninput = () => paint(color.value);
  factory.onclick = () => paint(defaultPaint(selected));
  model.onchange = () => selectId(model.value);
  window.addEventListener('hashchange', () => selectId(location.hash.slice(1)));
  for (const [id, step] of [
    ['prev', -1],
    ['next', 1],
  ] as const)
    element(id).onclick = () =>
      select(cars[(cars.indexOf(selected) + step + cars.length) % cars.length]!);
  lod.onchange = box.onchange = display;
  door.onclick = () => {
    const open = door.getAttribute('aria-pressed') !== 'true';
    door.setAttribute('aria-pressed', String(open));
    studio.setDoors(open);
  };
  element('spin').onclick = () => {
    spinning = !spinning;
    studio.setSpin(spinning);
    element('spin').setAttribute('aria-pressed', String(spinning));
  };
  element('reset').onclick = () => studio.reset(selected.dimensionsM);
  const surface = element<HTMLSelectElement>('surface');
  surface.onchange = () => void studio.setSurface(surface.value).catch(console.error);
  const hours = element('time').querySelectorAll<HTMLButtonElement>('button');
  for (const hour of hours)
    hour.onclick = () => {
      studio.setTime(hour.value);
      for (const other of hours) other.setAttribute('aria-pressed', String(other === hour));
    };
  element('lang').onclick = () => {
    switchLang();
    applyStatic();
    setOptions();
    model.value = selected.id;
    specs(selected);
    display();
    message.hidden = true;
  };

  setOptions();
  select(selected);
  message.hidden = true;
  document.documentElement.dataset.studioRenderer = 'city-pages';
}

void boot().catch(error => {
  console.error(error);
  setText(message, 'loadError');
  message.hidden = false;
});
