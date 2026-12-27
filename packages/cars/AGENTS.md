# Cars

Use [agent.json](agent.json) to select the source files for one task. Keep binary meshes and full catalog out of routine searches.

## Start

- Run `bun install --frozen-lockfile` once with Bun 1.5.0. Run `./check` from the root before handoff.
- List model IDs with `bun scripts/inspect.ts`. Inspect one with `bun scripts/inspect.ts vaz2107`. This reads current source data even before rebuilding.
- Test only the adapter with `bun test ./tests/catalog.test.ts`. The tests read the real GLBs.

## Changes

- Vehicle assets — keep IDs stable across manifest, specs and door definitions. Update file size, SHA-256, triangle counts by LOD and model credits with any GLB replacement. Geometry uses metres, +Y up, −Z forward, origin at ground centre. Wheels are separate. The collider is a box and cabin data describes door anchors.
- Specifications — preserve estimates and units. A false electric flag leaves fuel unknown. Explicit powertrain overrides need a variant source. City maintains its own copy of these assets.
- Catalog — change types and adapter together. Test malformed input and the exported shape. Treat a breaking change as a schema version change.
- Playground — use `/cars` on the City dev server. Its entry is `app/cars/index.html` and its controls live in `app/src/car-studio/`. For visual changes inspect desktop and mobile layouts and test model, paint, doors, LOD and bounds controls.

## Finish

Run `bun run build` after a catalog change. The check compares a temporary catalog export byte for byte and leaves the checkout untouched. Report checks performed and any visual checks skipped.
