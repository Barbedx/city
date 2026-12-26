# Poltava and Sumy survey packages in City

[World](https://github.com/vovche/world) owns the input manifests, committed OSM extracts,
intercity road profile and file hashes. [World Builder](https://github.com/vovche/world-builder)
owns the generator. City loads the resulting packages as static files and pins the expected
World output manifests in [packages.sha256](packages.sha256). The City wrapper checks those
pins before rebuilding with `--check`.

## Play locally

Run `bun run dev` and open `http://localhost:41060/fly?corridor`. City downloads
the published packages pinned in `map.lock.json`. An offline launch needs the packages
or their verified archives from an earlier download.

### Н-12 driving pilot

Open `/drive?route=poltava&camera=third` to start in a car just before the southern
edge of the Okhtyrka package. The next 1.3 km uses loaded Poltava survey tiles for
the road and ground under the car. The pilot uses the existing City car physics,
stops at missing surfaces or the end of the section, and leaves traffic and building
collision beyond the city boundary for the extended route.

## Rebuild and publish

Check out World and World Builder side by side. Set `WORLD_ROOT` if World lives elsewhere.
Run the following commands from City.

```sh
export WORLD_BUILDER_ROOT=/path/to/world-builder
map/survey/make.sh poltava --check
map/survey/make.sh sumy --check
mkdir -p app/public/{poltava,sumy}
cp -a .survey/poltava/poltava/. app/public/poltava/
cp -a .survey/sumy/sumy/. app/public/sumy/
```

With both rebuilt packages installed in `app/public`, `bun run map:publish poltava sumy`
publishes only the survey packages and updates `map.lock.json`.
The default City output directory is `.survey/`. Set `HEAVY_LOCK`
to the same path used by other heavy jobs. After an intentional map change, run the
corresponding command without `--check` to update the output locks in World.
To adopt the new packages in City, regenerate the two pins from the World checkout.

```sh
sha256sum map/survey/outputs/{poltava,sumy}.json > /path/to/city/map/survey/packages.sha256
```
