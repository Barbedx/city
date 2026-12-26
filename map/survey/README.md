# Poltava and Sumy survey packages in City

[World](https://github.com/vovche/world) owns the input manifests, committed OSM extracts,
intercity road profile and file hashes. [World Builder](https://github.com/vovche/world-builder)
owns the generator. City loads the resulting packages as static files and pins the expected
World output manifests in [packages.sha256](packages.sha256). The City wrapper checks those
pins before rebuilding with `--check`.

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

Open `/fly?corridor`. The default City output directory is `.survey/`. Set `HEAVY_LOCK`
to the same path used by other heavy jobs. After an intentional map change, run the
corresponding command without `--check` to update the output locks in World.
To adopt the new packages in City, regenerate the two pins from the World checkout.

```sh
sha256sum map/survey/outputs/{poltava,sumy}.json > /path/to/city/map/survey/packages.sha256
```
