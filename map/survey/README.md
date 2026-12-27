# Poltava and Sumy survey packages in City

[Українська версія](README.uk.md)

Update both language versions in the same change whenever you edit this guide.

[World](https://github.com/vovche/world) owns the input manifests, committed OSM extracts,
intercity road profile and file hashes. [World Builder](https://github.com/vovche/world-builder)
owns the generator. City loads the resulting packages as static files and pins the expected
World output manifests in [packages.sha256](packages.sha256). The City wrapper checks those
pins before rebuilding with `--check`.

## Play locally

Run `bun run dev` and open `http://localhost:41060/fly?corridor`. City downloads
the published packages pinned in `map.lock.json`. An offline launch needs the packages
or their verified archives from an earlier download.

### Drive to Poltava on Н-12

Open `/drive?route=poltava&camera=third` to start in a car just before the southern
edge of the Okhtyrka package. The route then streams Poltava survey tiles as the car
moves. City uses the road and bridge surfaces for physical support and stops the car
if it reaches an unloaded or unmapped section. Traffic and building collisions are
currently limited to the Okhtyrka package.

## Rebuild and publish

Set `WORLD_BUILDER_ROOT` and `WORLD_ROOT` if the checkouts are in custom locations.
Run the standard map command from City:

```sh
bun run map:build survey        # rebuild, verify and install both survey maps
bun run map:build poltava       # one destination and its corridor
bun run map:build sumy --check  # verify reproducibility against World
```

The build always runs the visual rules after verifying the driving geometry. It installs
the geometry and artwork together, refreshes the shared navigation atlas when both packages
are present, and updates the City pins for the World output manifests.

For visual-only iteration on the cached package, run
`bun run map:build poltava --only=roads,vegetation`.
The rules are `land`, `roads`, `buildings`, `vegetation`, `fields` and `street`.
`--only=all` refreshes the whole visual pass over the same geometry. A changed geometry
digest requires all visual rules to run again. The generated results live in `.survey/`
and are installed in `app/public`. Set `HEAVY_LOCK` to the machine's shared build lock
when it differs from the default workspace lock.

For a new target, add its manifest and pinned inputs to World, plus its geometry builder
and requirements to World Builder. The builder writes to `SURVEY_OUTPUT`. Use
`bun run map:build survey:<target>`; the visual rules are applied by the same entry point.

With both rebuilt packages installed in `app/public`, `bun run map:publish poltava sumy`
publishes only the survey packages and updates `map.lock.json`. New publications require
artwork generated from the exact geometry being published.
Keep the World output locks, City pins and the atlas together when adopting a new build.
