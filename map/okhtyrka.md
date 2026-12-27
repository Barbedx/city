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
