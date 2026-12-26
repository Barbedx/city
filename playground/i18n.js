const text = {
  en: {
    title: 'Cars · 3D Car Studio',
    studio: '3D STUDIO',
    canvas: '3D car model',
    loading: 'Loading…',
    loadError: 'Could not load the model.',
    spin: '↻ Rotate',
    reset: 'Reset view',
    openings: 'Doors, hood and trunk',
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
    wire: 'Wireframe',
    specs: 'SPECIFICATIONS',
    download: 'Download GLB ↓',
    note: 'Game specifications include estimates. The studio adds wheels separately.',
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
    front: 'Front door',
    frontLeft: 'Front left',
    frontRight: 'Front right',
    rearLeft: 'Rear left',
    rearRight: 'Rear right',
    driver: 'Driver door',
    slidingDoor: 'Sliding passenger door',
    passengerFront: 'Front passenger doors',
    passengerRear: 'Rear passenger doors',
    hood: 'Hood',
    boot: 'Trunk',
    closeAll: 'Close all',
    openDoors: 'Open all doors',
    closeDoors: 'Close all doors',
    'police-duster': 'Renault Duster II — Police',
    'police-corolla': 'Toyota Corolla 2017 — Police',
    'route-bus-city': 'City route bus',
    'route-bus-intercity': 'Intercity route bus',
    routeBusNote: 'City route model with original livery and interior.',
  },
  uk: {
    title: 'Cars · Автомобільна студія',
    studio: '3D СТУДІЯ',
    canvas: 'Тривимірна модель автомобіля',
    loading: 'Завантаження…',
    loadError: 'Помилка завантаження моделі.',
    spin: '↻ Обертати',
    reset: 'Початковий ракурс',
    openings: 'Двері, капот і багажник',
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
    wire: 'Сітка',
    specs: 'ХАРАКТЕРИСТИКИ',
    download: 'Завантажити GLB ↓',
    note: 'Параметри для гри містять оцінки. Колеса додаються у студії окремо.',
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
    front: 'Передні двері',
    frontLeft: 'Передні ліві',
    frontRight: 'Передні праві',
    rearLeft: 'Задні ліві',
    rearRight: 'Задні праві',
    driver: 'Водійські двері',
    slidingDoor: 'Зсувні двері салону',
    passengerFront: 'Передні двері салону',
    passengerRear: 'Задні двері салону',
    hood: 'Капот',
    boot: 'Багажник',
    closeAll: 'Закрити все',
    openDoors: 'Відкрити всі двері',
    closeDoors: 'Закрити всі двері',
    bogdan: 'Автобус «Богдан»',
    gazelle: 'Мікроавтобус «ГАЗель»',
    'police-duster': 'Renault Duster II — поліція',
    'police-corolla': 'Toyota Corolla 2017 — поліція',
    'route-bus-city': 'Міський маршрутний автобус',
    'route-bus-intercity': 'Міжміський маршрутний автобус',
    routeBusNote: 'Маршрутна модель із City з оригінальними лівреєю та салоном.',
  },
};

const storageKey = 'cars-playground-lang';
export const detectLang = (tags = []) => tags.some(tag => /^(uk|ru)\b/i.test(tag)) ? 'uk' : 'en';

function initialLang() {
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
export const t = (key, fallback = key) => text[lang][key] ?? fallback;
export function setText(element, key) {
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
  for (const element of document.querySelectorAll('[data-i18n]'))
    element.textContent = t(element.dataset.i18n);
  for (const element of document.querySelectorAll('[data-i18n-label]'))
    element.setAttribute('aria-label', t(element.dataset.i18nLabel));
  for (const element of document.querySelectorAll('[data-i18n-title]'))
    element.title = t(element.dataset.i18nTitle);
  const button = document.getElementById('lang');
  button.lang = lang === 'en' ? 'uk' : 'en';
  button.textContent = lang === 'en' ? 'Українська' : 'English';
}
