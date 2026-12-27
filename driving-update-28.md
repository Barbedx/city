# Behind the wheel in Okhtyrka

**Місто-герой** · [Driving update #28](https://github.com/vovche/city/pull/28) · [English image](https://raw.githubusercontent.com/vovche/city/9282781dc4696b70efe2fcdd6ec517805ccc518f/city-update-en.jpg) · [Зображення українською](https://raw.githubusercontent.com/vovche/city/9282781dc4696b70efe2fcdd6ec517805ccc518f/city-update-uk.jpg)

![View from the driver’s seat of the Jetta](wheel-f2-jetta-down.jpg)

The new driver’s view fits **21 car bodies and both bus types**. The cars include 19 catalog models, the special pickup and the fallback sedan. Turn into a side street and the driver’s hands follow the wheel. The speedometer responds to the car, the wipers sweep in the rain and the gauges light up at night. From the default driving view, press **V three times** or tap the camera button until it reads **Салон**.

## What changed

- **Driving and riding.** The driver you see through the window is the same person who gets out. Passenger views follow the cabin. Changing graphics quality preserves the car, camera and wanted level.
- **Traffic.** Cars check the front bumper against the stop line. Buses wait at barriers, leave space at junctions and carry delays through to the stop display. All four bus routes completed separate test laps covering **79.8 km** and **16 stops**.
- **City.** **22,367 houses** gained fitted roofs. We fixed a river drawn above the village, cameras hidden in trees, washed-out leaves on phones and a crash on detention reload.
- **Sound.** Six new licensed recordings bring the total to **12 loops for 14 car and bus IDs**. Several use related engines or other model years. [Credits and substitutions](https://github.com/vovche/city/blob/df630378ed2df7058b7613e3b69167125df7f233/app/public/assets/engines/CREDITS.txt)

| Riding through town | Route 1 at the centre stop |
|---|---|
| ![Passenger looking towards the driver](driver5-pov-window.jpg) | ![City bus by the stop](doors-lod3-centre-front.jpg) |

| Before | After |
|---|---|
| ![Village without roofs](float-sky1-walk0.jpg) | ![Fitted roofs and windowed houses](roof2-walk0.jpg) |

## What we measured

| Test | Result |
|---|---|
| [407 traffic scenarios](traffic-28.csv) | 57 hours 7 minutes and 179,133,043 vehicle updates. No red-light crossings or overlaps detected. 1,279 amber crossings recorded separately |
| Cockpits | About 60 FPS in seven scenarios on an Apple M1 Pro, including 1080p High, rain, night and an emulated phone viewport |
| Five 720p High drives | 1,805 frames. Median frame time 16.7 ms and 95th percentile 16.7–16.8 ms |
| Car geometry and textures | Low 27.50 → 22.67 MiB, Medium 102.78 → 74.83 MiB, High 109.62 → 97.91 MiB |
| Four buses at the station | Distance detail reduced bus draw calls from 52 to 28 and triangles from 87,236 to 34,784 |
| Automated checks | **2,680 passed** across the app (2,575), server (44), map tiler (22) and Chrome (39). App unit tests increased from 2,382 to 2,575 across this PR |

The traffic audit isolates traffic decisions. Players, pedestrians, police, parked obstacles, rail and full driving physics are outside that audit. The bus route laps used driving physics in separate tests. One extra city-centre run had a **450 ms pause**. Four instrumented repeats peaked at 33.3 ms. The cause remains open.

[Repeated frame measurements](frame-cost-28.csv) compare the base build with the game in #28. Each scenario ran three times per build in Chrome on Metal. Each run recorded 120 display frames, then 120 draws with a one-pixel GPU readback to measure rendering time separately. In 720p High daylight, median draw time rose from 10.5 to 12.2 ms. The 95th percentile rose from 15.0 to 15.2 ms. At 1080p High, median draw time fell from 13.5 to 11.1 ms. Median displayed frame time held at 16.7 ms on both builds.

## Next priorities

Check sustained performance on physical phones, investigate any repeated stalls and look for licensed recordings of the Samara, Tavria and GAZelle. Live mirrors still need a performance test before they can join the game.

## Коротко українською

У грі «Місто-герой» тепер можна сісти за кермо й бачити дорогу з салону. У 21 варіанті авто й двох типах автобусів працюють прилади, кермо та двірники. Для 22 367 будинків змоделювали дахи. Додали шість записів двигунів. Щоб перейти до виду з місця водія, тричі натисніть **V** зі стандартного ракурсу або виберіть **«Салон»** на телефоні.

У 407 симуляціях за 57 годин і 7 хвилин транспорт жодного разу не проїхав на червоне. Перетинів кузовів теж не виявили. Цей тест охоплював лише рух транспорту без участі гравця, пішоходів, поліції, припаркованих авто та залізниці. Проїзди на жовте врахували окремо. У семи тестах з місця водія на Apple M1 Pro гра показала близько 60 кадрів за секунду.

На середній якості моделі й текстури авто використовують на 27% менше відеопам’яті. Далі плануємо перевірити швидкодію на реальних телефонах, дослідити поодинокі затримки кадрів і знайти ліцензовані записи для «Самари», «Таврії» та «Газелі».

## Earlier changes

The previous four pull requests added [waypoints and editor fixes](https://github.com/vovche/city/pull/24), [close-up cars and engine audio](https://github.com/vovche/city/pull/25), [3D lights and Ukrainian police patrols](https://github.com/vovche/city/pull/26), and [bodywork, wheels, reflections and city lighting](https://github.com/vovche/city/pull/27).
