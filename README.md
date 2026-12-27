# Місто-герой

Охтирка у браузері: їздити й гуляти, літати, перебудовувати місто в редакторі.

## Де грати

| Сторінка          | На сайті                                                             | Локально (`bun run dev`)       |
| ----------------- | -------------------------------------------------------------------- | ------------------------------ |
| Стартовий екран   | [city.lyshenko.com](https://city.lyshenko.com/)                      | <http://localhost:41060/>      |
| Їздити й гуляти   | [city.lyshenko.com/drive](https://city.lyshenko.com/drive)           | <http://localhost:41060/drive> |
| Літати            | [city.lyshenko.com/fly](https://city.lyshenko.com/fly)               | <http://localhost:41060/fly>   |
| Редактор міста    | [city.lyshenko.com/build](https://city.lyshenko.com/build)           | <http://localhost:41060/build> |

Продакшн-збірка локально: `bun run build && bun run preview`, далі <http://localhost:41061/>.

3D-студії на тому самому сервері доступні за `/cars` і `/humans`.
Студія Humans завантажує Babylon.js із CDN, як і її окрема демоверсія.

## Розробка

Один клон City містить гру, [джерела карт](world/), [генератори](tools/world-builder/),
[Cars](packages/cars/) і [Humans](packages/humans/).
Готові карти завантажуються з релізів за версіями з `map.lock.json`.

```bash
bun run dev          # http://localhost:41060/ — перший запуск завантажить карту (~0,9 ГБ)
bun run map:build    # повністю перезібрати карту з даних, що лежать у репозиторії
```

Клієнт (гра в `app/`) і сервер (`server/`, Cloudflare Worker: статистика, кімнати, чат) розробляються
і тестуються окремо — жоден не потребує запущеного другого:

| Що                  | Клієнт                                        | Сервер                                           |
| ------------------- | --------------------------------------------- | ------------------------------------------------ |
| Запустити           | `bun run dev`                                 | `bun run dev:server` → <http://localhost:41063/> |
| Тести               | `bun run test:client`, `bun run test:browser` | `bun run test:server`                            |
| Формат, типи, тести | `bun run check:client`                        | `bun run check:server`                           |

`bun run dev` і `bun run check` без аргументів працюють як і раніше (усе разом). Щоб грати проти
локального сервера: `VITE_ROOM_SERVER=http://localhost:41063 VITE_STATS_URL=http://localhost:41063/api/stats
VITE_STUN_SERVER= bun run dev`. Деталі — у [server/README.md](server/README.md).

### Без інтернету

Усе нижче після одноразової підготовки (`bun install --frozen-lockfile` у `app/` і `tools/world-builder/map/`, `bun run
map:pull`, системний Chrome для браузерних тестів) працює без мережі і нічого не завантажує:

```bash
bun run dev:offline      # гра без сервера: статистика й кімнати вимкнені, жодного запиту назовні
bun run dev:server       # сервер у локальній емуляції Cloudflare; без TG_* не виходить за машину
bun run check            # формат, типи, тести клієнта й сервера, джерела карти
bun run test:browser     # headless Chrome
```

`--offline` (або `CITY_OFFLINE=1`) забороняє `bun install` і завантаження архівів карти: те, чого
бракує, називається помилкою, а не тягнеться з мережі. Що потребує інтернету і чому: кінотеатр на
YouTube і радіо (`src/site/cinema`, `src/audio/radio-stations.ts`) — це функції, які гравець вмикає
сам, без мережі вони просто не працюють; статистика й кімнати за замовчуванням ідуть на
продакшн-сервер, тому `dev:offline` вимикає їх (`VITE_STATS_URL`, `VITE_ROOM_SERVER` порожні), а для
локального сервера задайте їх вручну. Оновлення карти (`map:pull`) і оригінали арту (`sources:pull`) —
лише з мережею.

Для гри потрібні лише [Bun](https://bun.sh) і Git. Для перезбірки карти — ще `uv` (Python 3.12) і
Blender 5.3. Див. [інструкцію збірки Охтирки](map/okhtyrka.uk.md). `bun run dev` також завантажує
готові пакети [Полтави й Сум](map/survey/README.md) для `/fly?corridor`. Як долучитися до
моделей будівель — у [CONTRIBUTING.md](CONTRIBUTING.md), загальні правила розробки — в
[AGENTS.md](AGENTS.md).

Оригінали згенерованих текстур і моделей (1,9 ГБ) потрібні лише тим, хто їх змінює:
`bun run sources:pull`, далі за [map/art-sources.md](map/art-sources.md).

Дані карти: © учасники OpenStreetMap (ODbL), Microsoft Building Footprints, Meta/WRI Canopy Height.
Текстура околиць: Contains modified Copernicus Sentinel data 2025, processed by ESA.

## License

Noncommercial: code under PolyForm Noncommercial 1.0.0, our art and map sources under CC BY-NC 4.0.
Third-party material keeps its own licences. See [NOTICE](NOTICE) and [THIRD_PARTY.md](THIRD_PARTY.md).
