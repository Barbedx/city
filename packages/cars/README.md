# Cars

**English** · [Українська](README.uk.md)

[Agent guide](AGENTS.md) · [Task index](agent.json) · [llms.txt](llms.txt)

[Open the 3D playground](https://city.lyshenko.com/cars/) · [Catalog JSON](catalog.json) · [Model credits](models/CARS-CREDITS.txt)

City’s studio at `/cars` shows cars with the Pages renderer and route buses with their in-game models. Orbit and zoom, change the paint, select a detail level, or show the bounds. The studio opens driver doors on cars and passenger doors on route buses. The surface and time of day change the scene and its lighting.

Models face −Z with +Y up. Dimensions are in metres. Traffic models use separate wheels. For route buses, [models/route-buses.json](models/route-buses.json) lists the downloadable GLBs. Refresh them with `bun scripts/export-route-buses.js /path/to/city` after installing City’s client dependencies.

## Run locally

From the City root run `bun run dev` and open [http://localhost:41060/cars](http://localhost:41060/cars). In this folder, `bun install --frozen-lockfile` and `./check` verify the models and catalog. Run `bun run build` to refresh `catalog.json`.

The TypeScript adapter in src/index.ts combines models/manifest.json with src/car-specs.ts and src/car-doors.ts. The exported box is a coarse bound. Cabin metadata describes driver door anchors. Driving data includes estimates. A missing electric flag means unknown fuel. Optional powertrains need a source for each specific variant.

Derived from [City](https://github.com/vovche/city). See [NOTICE](NOTICE), [code license](LICENSE), [model attribution and adaptations](models/CARS-CREDITS.txt) and [viewer dependencies](THIRD_PARTY.txt).
