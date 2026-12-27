# Cars

**English** · [Українська](README.uk.md)

[Agent guide](AGENTS.md) · [Task index](agent.json) · [llms.txt](llms.txt)

[Open the 3D playground](https://vovche.github.io/cars/) · [Catalog JSON](catalog.json) · [Model credits](models/CARS-CREDITS.txt)

Explore 21 City vehicles. Orbit and zoom, compare body LODs, change paint, inspect wireframes and bounding boxes. Models face −Z with +Y up. Dimensions are in metres. The traffic models use separate wheels.
Use the controls below the car to toggle individual doors, all doors together, the hood or the luggage compartment where available. Close everything with **Close all**. The playground splits each closed shell on demand and adds simplified interiors. Hinge locations and opening shapes are approximate. The original GLBs and catalog triangle counts describe the closed bodies.

The GAZelle has a separate sliding passenger door. The scheduled city and intercity buses come from the City route renderer, with their original interiors, wheels, liveries and sliding door animations. Both route buses have one level of detail and are listed separately from the traffic catalog in [models/route-buses.json](models/route-buses.json). To refresh them from City, run `bun scripts/export-route-buses.js /path/to/city` with the City client dependencies installed. Set `BELL_CHROME_PATH` if Chrome is installed outside `/usr/bin/google-chrome`.

The ten original bodies use a neutral paint mask. Set the per-instance colour from `asset.paintSrgb` or override it with a custom sRGB colour. The factory button restores the model default. Glass, lights, plates and livery keep their own colours. Body budgets are 14,000 / 4,500 / 1,500 triangles for LOD 0 / 1 / 2.

Choose asphalt, paving stones, dirt, grass or snow below the viewport. Dawn, day, evening and night adjust illumination and shadows. Evening and night also enable headlight beams. These controls change only the preview.

The playground offers English and Ukrainian. Ukrainian or Russian in the browser’s preferred languages selects Ukrainian. The language button saves your choice for future visits.

## Build locally

```sh
bun install --frozen-lockfile
bun run typecheck
bun test
bun run build
python3 -m http.server 8080
```

Open http://localhost:8080/. GitHub Pages serves the root of main. Commit the regenerated catalog.json and viewer.js with source changes.

The TypeScript adapter in src/index.ts combines models/manifest.json with src/car-specs.ts and src/car-doors.ts. The exported box is a coarse bound. Cabin metadata describes driver door anchors. Driving data includes estimates. A missing electric flag means unknown fuel. Optional powertrains need a source for each specific variant.

Derived from [City](https://github.com/vovche/city). See [NOTICE](NOTICE), [code license](LICENSE), [model attribution and adaptations](models/CARS-CREDITS.txt) and [viewer dependencies](THIRD_PARTY.txt).
