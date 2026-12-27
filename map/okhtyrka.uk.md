# Охтирка

[English](okhtyrka.md)

[World](../world) містить вхідні дані міста й околиць, ручні правки редактора, виміри, пам’ятки
та джерела текстур. [World Builder](../tools/world-builder) збирає карту за допомогою Blender,
Python і Bun. City встановлює перевірений пакет, оновлює індекс бюджетів редактора й фіксує
опублікований реліз у `map.lock.json`.

Клон City містить обидва модулі. Задайте `WORLD_BUILDER_ROOT` або `WORLD_ROOT`, якщо потрібно
змінити їхні шляхи. Запускайте команди з кореня City.

```sh
bun run map:check
flock /path/to/shared-heavy.lock bun run map:build --to verify
bun run map:build --only install
bun run map:edit /path/to/session.edits chosen-slug
```

Повна команда `map:build` також встановлює перевірений пакет. Імпорт правок записує їх у World.
Для збірки потрібні uv, Bun і Blender 5.3. Змінна `MAP_WORK` задає каталог збірки.
Файл фіксації версій і релізи готових пакетів залишаються в City.
