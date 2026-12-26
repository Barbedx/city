# Cars

Use [agent.json](agent.json) to select the source files for one task. Keep the bundled viewer, binary meshes and full catalog out of routine searches.

## Start

- Run `bun install --frozen-lockfile` once with Bun 1.5.0. Run `./check` from the root before handoff.
- List model IDs with `bun scripts/inspect.ts`. Inspect one with `bun scripts/inspect.ts vaz2107`. This reads current source data even before rebuilding.
- Test only the adapter with `bun test ./tests/catalog.test.ts`. The tests read the real GLBs.

## Changes

- Vehicle assets — keep IDs stable across manifest, specs and door definitions. Update file size, SHA-256, triangle counts by LOD and model credits with any GLB replacement. Geometry uses metres, +Y up, −Z forward, origin at ground centre. Wheels are separate. The collider is a box and cabin data describes door anchors.
- Specifications — preserve estimates and units. A false electric flag leaves fuel unknown. Explicit powertrain overrides need a variant source. City maintains its own copy of these assets.
- Catalog — change types and adapter together. Test malformed input and the exported shape. Treat a breaking change as a schema version change.
- Playground — edit the source under playground/ and index.html. For visual changes serve the root with `python3 -m http.server 8080`, inspect desktop and mobile layouts, switch vehicles and LODs, test paint, wireframe and bounds.

## Finish

Run `bun run build` after a catalog or bundle change. Include both changed generated files. The check compares a temporary rebuild byte for byte and leaves the checkout untouched. A push to main publishes the root on GitHub Pages. Report checks performed and any visual checks skipped.
