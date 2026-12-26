# Okhtyrka

[World](https://github.com/vovche/world) owns the inner and regional inputs, authored sources,
editor edits, measured inputs, landmarks and texture references. [World Builder](https://github.com/vovche/world-builder)
runs the Blender, Python and Bun build. City installs the verified package, updates the editor
budget index and pins the published release through `map.lock.json`.

Check out World and World Builder side by side. Set `WORLD_BUILDER_ROOT` in City if the builder
is elsewhere. Set `WORLD_ROOT` if the World checkout lives elsewhere. Run from City.

```sh
bun run map:check
flock /path/to/shared-heavy.lock bun run map:build --to verify
bun run map:build --only install
bun run map:edit /path/to/session.edits chosen-slug
```

A full `map:build` alone also installs the verified package. Edit imports write to World.
The build needs UV, Bun and Blender 5.3. `MAP_WORK` controls the build directory.
The lock and releases for the current playable package remain in City.
