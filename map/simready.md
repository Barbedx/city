# NVIDIA SimReady для «Міста-героя»

## Готовий набір

[13 предметів](../app/public/assets/things/simready/models.json) для СТО, торгівлі й розвантаження — окремі статичні GLB в `app/public/assets/things/simready/`. На мапі використано 11 моделей: на кожній СТО є шиномонтажний верстат, домкрат, компресор і візок. Генератори стоять біля вітрин магазинів, холодильники — збоку від кіосків.

[Майданчики розвантаження](../app/tools/things/cargo.ts) розташовані вздовж стін у промзонах `landuse=industrial` і за магазинами, навпроти фасадів із вітринами. У кожній групі є палета з товаром. Біля неї можуть стояти порожній піддон, ящики, гідравлічний візок або єврокуби. Якщо хоча б один предмет не вміщується, планувальник шукає інше місце для всієї групи. Щоб оновити `street.json` після змін мапи, запусти `cd app && bun tools/things/plan-street.ts`.

Основний рендерер міста додає обидва рівні цих 11 моделей до спільного буфера вуличних предметів із 32-бітними індексами. Окремі кавові та снекові автомати NVIDIA гра не завантажує. Класичний режим не використовує цей шар.

- `<name>.glb` — спрощена сітка NVIDIA з кольорами й затіненням у вершинах, `<name>_far.glb` — окремий силует за розмірами оригіналу. Одиниці — метри, +Y вгору, основа на y = 0, фасади автоматів і холодильника дивляться вздовж −Z. Межі зіткнень задано [окремо](../app/src/render/city/things/equipment.ts).
- `models.json` містить кількість трикутників у зібраній вихідній сцені (`source`) і кількість трикутників та байтів обох GLB. На відміну від огляду нижче, тут враховано повтори сіток у USD.
- [Джерела й зміни](../app/public/assets/things/simready/CREDITS.txt) · [зафіксована ревізія, хеші маніфестів і ліміти](../app/tools/simready/catalog.json).

### Відтворення

Тільки для перебудови моделей, не для запуску гри. Підготувати поза репозиторієм `SOURCE/<package>/` зі збереженням шляхів із зафіксованої ревізії NVIDIA. Для кожного пакета потрібні `com.nvidia.simready.packaging.json`, `.metadata/com.nvidia.simready.packaging.bom.json` та `simready_usd/payloads/{base.usda,instances.usda,materials.usda,geometries.usd}`. Лише для генератора додати `simready_usd/Textures/t_appliance_powergenerator_a01_alb.png`. Попередження OpenUSD про відсутній шар `Physics/physics.usda` очікуване: фізика симулятора не потрібна.

З кореня репозиторію в окремому середовищі Python 3.12 (`usd-core==26.11`, `numpy==2.6.0`, `Pillow==13.0.0`) та зі встановленими залежностями `app/`:

```bash
flock /tmp/city-heavy.lock python -B app/tools/simready/extract.py "$SOURCE" "$WORK"
flock /tmp/city-heavy.lock bun app/tools/simready/build.ts "$WORK"
(cd app && bun test ./tests/unit/simready.test.ts)
```

`WORK` — тимчасовий каталог для проміжних сіток поза репозиторієм. Обидва кроки працюють локально.

## Можливі місця

Перший кандидат — **компресор і шиномонтажний верстат для СТО «Тихий хід»**. На [трьох майданчиках](../app/src/drive/garages.ts) водій зупиняється біля [стопки шин і скрині](../app/src/render/garage-mesh.ts). Обладнання збоку від розмітки зробить місце впізнаваним без зміни заїзду чи механіки ремонту.

- **Кіоски.** Генератор і холодильна вітрина біля окремих точок. Для [377 автоматів](../app/src/drive/vending-spots.json) цікавіше запекти вигляд полиць на фасад [наявної моделі](../app/src/render/vending-mesh.ts), ніж замінювати її на важку сітку. [Дальність показу](../app/src/app/vending.ts) — 150 м.
- **Склади й магазини.** Палета з коробками, гідравлічний візок і єврокуб утворюють майданчик розвантаження. Для клітки єврокуба варто спробувати текстуру замість прутів.
- **Ремонт тротуару.** Помаранчеве огородження, вишка-тура і конуси. Сітку огородження варто запекти, а сам конус дешевше зібрати з простих форм.
- **Двори.** Велосипед, тачка й баки [вже є](../app/tools/things/catalog.py). Замість повної заміни — варіанти для окремих місць, наприклад пошкоджений велосипед біля майстерні.

## Перевірена вибірка

У [каталозі NVIDIA](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844) 3 285 каталогів верхнього рівня. Нижче — 30 пакетів, для яких перевірено мініатюри та маніфести. МБ — сума розмірів файлів у `.metadata/com.nvidia.simready.packaging.bom.json` (включно з прев’ю та можливими копіями текстур у `source_assets`), не розмір майбутнього GLB.

Для 16 моделей підраховано `sum(n - 2)` за кількістю вершин кожної грані всіх сіток `UsdGeom.Mesh` у `simready_usd/payloads/geometries.usd` (OpenUSD 26.11). Це геометрія джерела без урахування повторів і видимості у сцені. Прочерк — не вимірювали.

Для порівняння: у [міській бібліотеці](../app/public/assets/things/things.json) дворовий велосипед має 550 трикутників зблизька і 28 здалеку. [Пакувальник](../app/src/render/city/things/library-pack.ts) допускає 65 536 вершин на **всю** бібліотеку. Тому для повторюваних об’єктів доцільні спрощені моделі у двох рівнях деталізації з матеріалами гри. Вихідні USD та MDL у клієнт не потрібні.

### СТО

| Пакет NVIDIA | МБ | Трикутники |
| --- | ---: | ---: |
| [storage_tire_rack_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/storage_tire_rack_a01) | 521.3 | 283 136 |
| [tireTool_tire_changer_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/tireTool_tire_changer_a01) | 1573.9 | — |
| [vehicleSupport_floor_jack_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/vehicleSupport_floor_jack_a01) | 259.6 | 423 532 |
| [equipment_airCompressor_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/equipment_airCompressor_a01) | 628.8 | — |
| [equipment_tools_trolley_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/equipment_tools_trolley_a01) | 2052.9 | — |
| [wheelAssembly_tire_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/wheelAssembly_tire_a01) | 89.0 | — |

### Транспорт і двори

| Пакет NVIDIA | МБ | Трикутники |
| --- | ---: | ---: |
| [vehicle_bicycle_green_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/vehicle_bicycle_green_a01) | 149.3 | 480 183 |
| [vehicle_bicycle_damagedBlue_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/vehicle_bicycle_damagedBlue_a01) | 184.7 | — |
| [vehicle_scooter_white_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/vehicle_scooter_white_a01) | 469.3 | — |
| [trashCan_wheeled_green_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/trashCan_wheeled_green_a01) | 51.3 | 88 370 |
| [waste_recycling_container_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/waste_recycling_container_a01) | 260.9 | — |
| [wasteManagement_trashBin_wheeled_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/wasteManagement_trashBin_wheeled_a01) | 231.8 | — |

### Склад

| Пакет NVIDIA | МБ | Трикутники |
| --- | ---: | ---: |
| [vehicle_forklift_orange_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/vehicle_forklift_orange_a01) | 41.6 | 329 976 |
| [warehouse_container_h20_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/warehouse_container_h20_a01) | 24.3 | 65 928 |
| [ibcTank_a02](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/ibcTank_a02) | 38.6 | 135 566 |
| [palletJack_lowProfile_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/palletJack_lowProfile_a01) | 22.4 | — |
| [pallet_assembly_a02](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/pallet_assembly_a02) | 106.0 | 103 036 |
| [pallet_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/pallet_a01) | 32.5 | 2 052 |

### Ремонт і обладнання

| Пакет NVIDIA | МБ | Трикутники |
| --- | ---: | ---: |
| [construction_trafficCone_doubleBand_b01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/construction_trafficCone_doubleBand_b01) | 4.2 | 14 724 |
| [barrier_wall_plastic_orange_a03](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/barrier_wall_plastic_orange_a03) | 47.2 | 287 330 |
| [barrier_fence_metal_a02](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/barrier_fence_metal_a02) | 22.7 | 3 388 |
| [scaffold_rolling_steel_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/scaffold_rolling_steel_a01) | 72.1 | — |
| [construction_wheelbarrow_metal_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/construction_wheelbarrow_metal_a01) | 561.6 | — |
| [appliance_powerGenerator_taiwanese_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/appliance_powerGenerator_taiwanese_a01) | 157.4 | 198 049 |

### Торгівля

| Пакет NVIDIA | МБ | Трикутники |
| --- | ---: | ---: |
| [machine_vending_snacksDrinks_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/machine_vending_snacksDrinks_a01) | 879.2 | — |
| [machine_coffee_vending_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/machine_coffee_vending_a01) | 352.6 | 193 433 |
| [facilityEquipment_beverageFridge_display_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/facilityEquipment_beverageFridge_display_a01) | 898.4 | 92 646 |
| [crate_green_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/crate_green_a01) | 31.7 | 60 744 |
| [warehouse_bottleCrate_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/warehouse_bottleCrate_a01) | 38.8 | — |
| [handTruck_convertible_steel_red_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/handTruck_convertible_steel_red_a01) | 46.9 | — |

## Ліцензія

[Картка датасету](https://huggingface.co/datasets/nvidia/simready-assets) й `com.nvidia.simready.packaging.json` усіх 30 пакетів вказують [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.uk). Приклад: [маніфест](https://huggingface.co/datasets/nvidia/simready-assets/blob/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/equipment_tools_trolley_a01/com.nvidia.simready.packaging.json) та [ліцензія пакета](https://huggingface.co/datasets/nvidia/simready-assets/blob/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/equipment_tools_trolley_a01/.metadata/LICENSE.txt).

Для поширення адаптації слід зберегти надані повідомлення про права, вказати автора, джерело, ліцензію та зміни у [сторонніх матеріалах](../THIRD_PARTY.md) і титрах відповідного пакета. Наприклад: «NVIDIA — SimReady Assets, [equipment_airCompressor_a01](https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/equipment_airCompressor_a01), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); спрощено геометрію, замінено матеріали».
