# Survey Map Specification (`map/survey/`)

Portable, standalone specification and stdlib-only verifier for deterministic 1 km survey tile
packages, formalized from the Poltava and Sumy survey builders. It has no dependency on `app/` or
`server/`.

## Contents

- [SPEC.md](SPEC.md) — normative specification (coordinate frame, acquisition, geometry/DEM rules,
  binary package contract, verification invariants, extraction roadmap).
- [target.schema.json](target.schema.json) — Draft 2020-12 JSON Schema for target manifests.
- [check.py](check.py) — pure-Python (stdlib only) target validator and package verifier CLI.
- [targets/poltava.json](targets/poltava.json) — Okhtyrka → Н-12 → Poltava target config.
- [targets/sumy.json](targets/sumy.json) — Okhtyrka → Н-12 → Trostianets → Boromlya → Sumy target config.

- [sources.lock.json](sources.lock.json) — checked-in input paths and public downloads pinned by SHA-256.
- [inputs/](inputs/) — OSM extracts and source manifests.
- [intercity-profile.json](intercity-profile.json) — raised road profile for the two corridors,
  based on the City R-46 and Vysoke road presets.
- [outputs/](outputs/) — expected size and SHA-256 for each generated file.

Build with [World Builder](https://github.com/vovche/world-builder), passing this checkout as
`WORLD_ROOT`. It ran the same generator previously hosted by City. Commit intentional changes
to output locks in World after rebuilding. Keep generated tiles in the builder's data directory.

## Quick start

Validate a target manifest (checks bbox ordering, exact 1°×1° Copernicus DEM tile list, z9
Microsoft quadkeys, projection/quantization bounds, height table, and licenses):

```sh
python3 -B map/survey/check.py validate-target map/survey/targets/poltava.json
python3 -B map/survey/check.py validate-target map/survey/targets/sumy.json
```

Verify a built survey package against its target manifest (pure stdlib; checks license files,
canonical tile layout, 9-layer binary format, bounds, place tiles, 100% 5 m route coverage,
elevation range, route step continuity, settlement water bands, triangle totals, raw/gzip bytes,
and 3×3 streaming window budget):

```sh
python3 -B map/survey/check.py verify-package map/survey/targets/sumy.json /path/to/sumy
```

Note: legacy `map/poltava/fetch.sh` did not pass `--strategy=smart` to `osmium extract`;
`targets/poltava.json` captures the normalized `"smart"` contract required for all new builds.

## Adding a new city / corridor target

1. Copy [targets/sumy.json](targets/sumy.json) to `targets/<name>.json`.
2. Set `name`, `description`, `bbox` (`[min_lon, min_lat, max_lon, max_lat]`), `corridor_buffer_m`,
   `route` (`start`, `end`, `preferred_refs`), and `settlements` (with OSM names, area bounds, and
   optional `water_check_j_range` / `min_water_tris`).
3. Keep `origin` on the shared Okhtyrka frame if packages should align with existing survey maps,
   or define a new origin for an independent region.
4. Set `dem.tiles` and `buildings.ms_quadkeys_z9` to the exact tiles/quadkeys covering `bbox`
   (running `validate-target` prints the expected lists if they differ).
5. Run `python3 -B map/survey/check.py validate-target map/survey/targets/<name>.json`, build the
   package inside a locked data directory (`flock "$HEAVY_LOCK" ...`), and pass `verify-package`
   before copying into a viewer.
