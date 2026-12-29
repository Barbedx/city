const text: Record<'en' | 'uk', Record<string, string>> = {
  en: {
    bicycle: 'Bicycle',
    scooter: 'Kick scooter',
    ebike: 'Electric MTB',
    karpaty: 'Karpaty moped',
    ural: 'Ural sidecar',
    title: 'Cars · 3D Car Studio',
    studio: 'CITY RENDERER',
    canvas: '3D car model',
    loading: 'Loading…',
    loadError: 'Could not load the model.',
    spin: '↻ Rotate',
    reset: 'Reset view',
    openings: 'Vehicle doors',
    surface: 'Surface',
    asphalt: 'Asphalt',
    pavers: 'Paving stones',
    dirt: 'Dirt',
    grass: 'Grass',
    snow: 'Snow',
    time: 'Time of day',
    dawn: 'Dawn',
    day: 'Day',
    dusk: 'Evening',
    night: 'Night',
    orbit: 'Drag to orbit · Scroll to zoom',
    credits: 'Model credits ↗',
    model: 'Model',
    prev: 'Previous model',
    next: 'Next model',
    paint: 'Body paint',
    factory: 'Factory colour',
    custom: 'Custom colour',
    lod: 'Body level of detail',
    bounds: 'Bounding box',
    specs: 'SPECIFICATIONS',
    download: 'Download GLB ↓',
    generatedNote: 'Generated in City.',
    'army-pickup': 'Military pickup',
    'army-carrier': 'Armoured car',
    'army-tank': 'Tank',
    'hero/sedan': 'City sedan',
    'route-bus-gazelle': 'GAZelle minibus',
    'route-bus-ruta': 'Ruta minibus',
    'route-bus-bogdan': 'Bohdan bus',
    'route-bus-intercity': 'MAN intercity coach',
    note: 'Triangle counts include the details fitted in City.',
    'hero/cybertruck': 'Tesla Cybertruck',
    'route-bus-sprinter': 'Mercedes-Benz Sprinter L3H2',
    length: 'Length',
    width: 'Width',
    height: 'Height',
    mass: 'Mass',
    drive: 'Drivetrain',
    speed: 'Top speed',
    metre: 'm',
    kilogram: 'kg',
    kmh: 'km/h',
    second: 's',
    triangles: 'triangles',
    driver: 'Driver door',
    passengerDoors: 'Passenger doors',
    boot: 'Trunk',
    'police-duster': 'Renault Duster II — Police',
    'police-corolla': 'Toyota Corolla 2017 — Police',
    'route-bus-city': 'City route bus',
    routeBusNote: 'City route model with original livery and interior.',
  },
  uk: {
    bicycle: 'Велосипед',
    scooter: 'Самокат',
    ebike: 'Електровелосипед',
    karpaty: 'Мопед «Карпати»',
    title: 'Cars · Автомобільна студія',
    studio: 'РЕНДЕР CITY',
    canvas: 'Тривимірна модель автомобіля',
    loading: 'Завантаження…',
    loadError: 'Помилка завантаження моделі.',
    spin: '↻ Обертати',
    reset: 'Початковий ракурс',
    openings: 'Двері транспорту',
    surface: 'Покриття',
    asphalt: 'Асфальт',
    pavers: 'Бруківка',
    dirt: 'Ґрунт',
    grass: 'Трава',
    snow: 'Сніг',
    time: 'Пора доби',
    dawn: 'Світанок',
    day: 'День',
    dusk: 'Вечір',
    night: 'Ніч',
    orbit: 'Перетягніть для огляду · Коліщатко для масштабу',
    credits: 'Автори моделей ↗',
    model: 'Модель',
    prev: 'Попередня модель',
    next: 'Наступна модель',
    paint: 'Фарба кузова',
    factory: 'Початковий колір',
    custom: 'Власний колір',
    lod: 'Деталізація кузова',
    bounds: 'Габарити',
    specs: 'ХАРАКТЕРИСТИКИ',
    download: 'Завантажити GLB ↓',
    generatedNote: 'Модель створюється безпосередньо у грі.',
    'army-pickup': 'Військовий пікап',
    'army-carrier': 'Бронеавтомобіль',
    'army-tank': 'Танк',
    'hero/sedan': 'Седан City',
    'route-bus-gazelle': 'Газель · маршрутка',
    'route-bus-ruta': 'Рута · маршрутка',
    'route-bus-bogdan': 'Богдан · маршрутний автобус',
    'route-bus-intercity': 'MAN · туристичний автобус',
    note: 'Кількість трикутників враховує деталі, які додає гра.',
    'hero/cybertruck': 'Tesla Cybertruck',
    'route-bus-sprinter': 'Mercedes-Benz Sprinter L3H2',
    length: 'Довжина',
    width: 'Ширина',
    height: 'Висота',
    mass: 'Маса',
    drive: 'Привід',
    speed: 'Макс. швидкість',
    metre: 'м',
    kilogram: 'кг',
    kmh: 'км/год',
    second: 'с',
    triangles: 'трикут.',
    driver: 'Водійські двері',
    passengerDoors: 'Пасажирські двері',
    boot: 'Багажник',
    bogdan: 'Автобус «Богдан»',
    gazelle: 'Мікроавтобус «ГАЗель»',
    'police-duster': 'Renault Duster II — поліція',
    'police-corolla': 'Toyota Corolla 2017 — поліція',
    'route-bus-city': 'Міський маршрутний автобус',
    routeBusNote: 'Маршрутна модель із City з оригінальними лівреєю та салоном.',
  },
};

const storageKey = 'cars-playground-lang';
export const detectLang = (tags: readonly string[] = []): 'en' | 'uk' =>
  tags.some(tag => /^(uk|ru)\b/i.test(tag)) ? 'uk' : 'en';

function initialLang(): 'en' | 'uk' {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'en' || saved === 'uk') return saved;
  } catch {
    // Storage may be blocked.
  }
  const browser = globalThis.navigator;
  return detectLang(browser?.languages?.length ? browser.languages : [browser?.language ?? 'en']);
}

let lang = initialLang();
export const getLang = () => lang;
export const t = (key: string, fallback = key) => text[lang][key] ?? fallback;
export function setText(element: HTMLElement, key: string) {
  element.dataset.i18n = key;
  element.textContent = t(key);
}

export function switchLang() {
  lang = lang === 'en' ? 'uk' : 'en';
  try {
    localStorage.setItem(storageKey, lang);
  } catch {
    // The live switch still works without storage.
  }
}

export function applyStatic() {
  document.documentElement.lang = lang;
  document.title = t('title');
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]'))
    element.textContent = t(element.dataset.i18n!);
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n-label]'))
    element.setAttribute('aria-label', t(element.dataset.i18nLabel!));
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n-title]'))
    element.title = t(element.dataset.i18nTitle!);
  const button = document.getElementById('lang')!;
  button.lang = lang === 'en' ? 'uk' : 'en';
  button.textContent = lang === 'en' ? 'Українська' : 'English';
}
