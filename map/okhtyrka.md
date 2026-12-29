# Okhtyrka

[Українська версія](okhtyrka.uk.md)

[World](../world) owns the inner and regional inputs, authored sources,
editor edits, measured inputs, landmarks and texture references. [World Builder](../tools/world-builder)
runs the Blender, Python and Bun build. City installs the verified package, updates the editor
budget index and pins the published release through `map.lock.json`.

A City checkout includes both modules. Set `WORLD_BUILDER_ROOT` or `WORLD_ROOT` to override their
paths. Run the commands from the City root.

```sh
bun run map:check
flock /path/to/shared-heavy.lock bun run map:build --to verify
bun run map:build --only install
bun run map:edit /path/to/session.edits chosen-slug
```

A full `map:build` alone also installs the verified package. Edit imports write to World.
The build needs UV, Bun and Blender 5.3. `MAP_WORK` controls the build directory.
The lock and releases for the current playable package remain in City.

## Checking the playable map

`bun run map:quality` reads the installed Okhtyrka package and every destination in
`app/src/app/survey-packages.json`. Install the client dependencies and the neighbouring
packages first. To check a staged replacement without installing it, use
`bun run map:quality okhtyrka=/path/to/merged poltava=/path/to/poltava`.

The audit compares decoded surface geometry with wheel support. It samples the main routes
and access roads in both directions, city road centrelines, tile boundaries along the routes,
rail beds, crossings and obstacles. This is sampling, not an exhaustive collision proof.
A route gap, buried rail, interior obstruction or step over 3 cm blocks installation,
publication and deployment. Edge cases such as an object at the verge or a crossing outside
the mapped corridor are warnings. A build stopped at `--to verify` does **not** install a package.

`.cache/quality.json` contains counts, representative coordinates grouped by tile and 20 m cell,
and fingerprints of the packages and validator. Each gate reruns the check. To see critical
markers in local `/build`, enable the issues layer with the matching world version installed.
For the two streamed regression sites run `bun test ./tests/browser/map-quality.test.ts`
from `app` under the shared heavy-job lock. Screenshots go to `app/tests/output/quality-*.png`.
