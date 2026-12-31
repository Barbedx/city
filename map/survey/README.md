# Poltava and Sumy survey packages in City

[Українська версія](README.uk.md)

Update both language versions in the same change whenever you edit this guide.

[World](../../world) owns the input manifests, committed OSM extracts,
intercity road profile and file hashes. [World Builder](../../tools/world-builder)
owns the generator. City loads the resulting packages as static files and pins the expected
World output manifests in [packages.sha256](packages.sha256). The City wrapper checks those
pins before rebuilding with `--check`.

## Play locally

Run `bun run dev` and open `http://localhost:41060/drive`. City downloads the published packages
pinned in `map.lock.json`. An offline launch needs the packages or their verified archives from
an earlier download.

When the player approaches a mapped exit, City loads the adjoining survey package in the same
session. To start in a car near an exit on Н-12, open `/drive?route=poltava&camera=third` or
`/drive?route=sumy&camera=third`. You can also use **M** to find either destination and go there
with your current vehicle. City uses road and bridge surfaces for physical support and stops
the car at an unloaded or unmapped section. Traffic and building collisions currently use the
Okhtyrka package. The build reads street names and railway lines from OSM for survey packages.
Tracks appear in the scene and on the detailed map. The railway pass writes
`rail-crossings.json` with OSM way and node IDs, crossing classification and vertical order.
Unresolved crossings are reported without creating a level crossing. City uses OSM settlement
outlines for destination signs and HUD hints wherever the extract has a matching boundary.

## Rebuild and publish

A City checkout includes both modules. Set `WORLD_BUILDER_ROOT` or `WORLD_ROOT` to override their paths.
Run the standard map command from City:

```sh
bun run map:build survey        # rebuild, verify and install both survey maps
bun run map:build poltava       # one destination and its corridor
bun run map:build sumy --check  # verify reproducibility against World
```

The build always runs the visual rules after verifying the driving geometry. It installs
the geometry and artwork together, refreshes the shared navigation atlas for installed registered
packages, and updates the City pins for the World output manifests.

For visual-only iteration on the cached package, run
`bun run map:build poltava --only=roads,vegetation`.
The rules are `land`, `roads`, `buildings`, `vegetation`, `fields`, `street` and `railways`.
An urban build also has `yards`, `walks` and `signs`.
`--only=all` refreshes the whole visual pass over the same geometry. A changed geometry
digest requires all visual rules to run again. The generated results live in `.survey/`
and are installed in `app/public`. Set `HEAVY_LOCK` to the machine's shared build lock
when it differs from the default workspace lock.

For a new target, add its manifest and pinned inputs to World, plus its geometry builder
and requirements to World Builder. The builder writes to `SURVEY_OUTPUT`. Use
`bun run map:build survey:<target>`; the visual rules are applied by the same entry point.

To enable driving to a new destination, register its package in
[survey-packages.json](../../app/src/app/survey-packages.json). Set its road label, approach pose,
seam edge and direction, and measured height offsets for the road and terrain. Build from the
same world origin and join the route to existing mapped roads. The build updates the navigation
atlas from the registered packages, and `bun run map:publish <target>` pins the package for
automatic download. The same streamer handles the new route in the game.

With both rebuilt packages installed in `app/public`, `bun run map:publish poltava sumy`
publishes only the survey packages and updates `map.lock.json`. New publications require
artwork generated from the exact geometry being published.
Keep the World output locks, City pins and both atlas files together when adopting a new build.
The map uses `app/src/app/corridor-atlas.json` immediately. Street labels load from the adjacent
`corridor-streets.json` as the player approaches the edge of Okhtyrka.

## Inspect building estimates before meshing

From City, use `bun run map:analyze --pilot` for the six fixed street samples, or
`bun run map:analyze` for the full extracts. To analyse just one target, put `poltava` or
`sumy` before any flag. The command uses the committed OSM inputs, not installed tiles.
It runs offline and needs Python 3.12 and the survey dependencies already cached by `uv`.
Set `HEAVY_LOCK` to the same file as for builds. It neither installs nor publishes maps.

Look in `.survey/urban/<target>/` (or `$SURVEY_DATA/urban/<target>/`). `city.jsonl` has one
record per OSM building area, keyed by way or relation. `city.json` summarises the results.
The pilot writes `pilot.jsonl`, `pilot.json` and a `pilot.svg` plan instead, using the same context but only
exporting centroids within 160 m of the [cameras](../../tools/world-builder/map/survey/urban_sites.json).
Both modes evaluate the **whole extract**, not just the city limits or the clipped game map.
For each known integer storey count (1–60), the estimate hides the building's height and
levels and excludes donors in its 200 m square. The reported error is in storeys. The sample
of tagged buildings may not represent untagged ones. Microsoft-only footprints are not analysed.

`tags` preserves selected observations. `district` describes nearby uses, not administrative
boundaries. `useSource` and `heightSource` distinguish facts from estimates. A `front` is a
candidate street-facing wall, not an observed door. The clear strip and rear depth are plan-view
estimates, not property boundaries. Trees and parking are alternative fits alongside a sidewalk,
not permissions to place objects. No visible wall within 65 m gives `front: null`.

Normal builds ignore the analysis. For an **opt-in full rebuild and installation**, run e.g.
`SURVEY_URBAN_DIR="$PWD/.survey/urban" bun run map:build sumy` after full analysis. This updates
the usual output locks. A partial artwork pass cannot change geometry. The builder verifies the
input and profile hashes and uses estimates only for missing heights and levels. Rerun analysis
when changing rules. The analysis itself does not modify the game.

### Urban facades and roofs

```sh
bun run map:analyze
SURVEY_URBAN_DIR="$PWD/.survey/urban" bun run map:build survey
```

With `SURVEY_URBAN_DIR` the `buildings` pass also matches wall segments to whole OSM
outlines. It selects brick apartments, panel blocks, detached homes, older low-rise streets
or storefronts. A candidate entrance belongs only to the street wall. The roof pass honours
mapped flat, gabled and hipped roofs and supported colours where a cottage roof fits.
On a cached urban build, use the same environment with `--only=buildings` to refresh both
roofs and facades. This does not update storey heights. Keep the variable set for `--check`
when reproducing an urban build.

`art/facades` stores one little-endian 16-bit code per vertical triangle in layer 7. The two
halves of each wall share a code. Unmatched walls and older packages keep the original
material. The shared NB3 atlas `app/public/assets/survey/facades.webp` is a static input,
not generated during builds. The first eight rows of its 4 × 12 grid hold windows, balconies
and entrances. The last four hold blank walls, high windows, doors and gates in red brick,
timber, pale brick and corrugated metal. These are textures, not accessible doors or solid balconies.

The `buildings` pass also reads the local Microsoft parts from `ms/`. It matches packed corners,
rejects overlap with OSM footprints and verifies each wall against the outline. The use of an
untagged footprint is an estimate: for example, a 4 × 6 m rectangle in a mapped garage zone
can get a garage gate; near a detached home (within 18 m) outside that zone it can get a shed door.
Without either clue it stays unclassified. Explicit homes, shops and amenities are not candidates.
`service_buildings.py` selects a clear front, preferring a long side for garage rows.
The reserved storey value 61 selects a service layout, not a height. The build reports matched
outlines by source, not a count of confirmed businesses.

### Urban planting

After a full analysis, `SURVEY_URBAN_DIR="$PWD/.survey/urban" bun run map:build sumy --only=vegetation`
refreshes the vegetation of a cached package and installs it. Substitute `poltava` for the other
route. Without the variable the pass produces only the original woods and orchards.

`art_green.py` adds mapped trees (`actual`), street rows (`avenue`), narrow verges beside
existing paths (`verge`), apartment courtyards (`court`), private gardens (`garden`) and
shrubs (`shrub`). Only `actual` positions come from OSM tree nodes. Totals in the build log
cover the whole extract, not municipal boundaries. Candidates are snapped to the 2 cm grid
before checking the finished terrain and obstacles. Frontage access, junctions and mapped
street objects reserve space. A missing path needs a 1.8 m walking strip. Willows and bushes
(`shore`) stand in clumps along drawn water. Material 13 uses
heights below 2 m for ground-level foliage, without trunks. No collision shapes are added.

### Private yards

The opt-in urban vegetation pass also builds `yards`. To install only fences and driveway
aprons over a cached package with vegetation, run:

```sh
SURVEY_URBAN_DIR="$PWD/.survey/urban" bun run map:build sumy --only=yards
```

`yard_plan.py` prefers mapped fences around detached housing and reserves gates and access
rays to front walls. Inferred frontage and side lines are estimates, **not cadastral data**.
`art_yards.py` cuts them around the final road, path, building, water and planting geometry.
A short setback can have an opening without leaves. Only a clear approach with both jambs
gets a pair of permanently open leaves when there is enough depth. Gravel aprons follow the
terrain and do not change its elevation for wheels.

The optional `yards` group 35 stores eight little-endian uint16s per panel: two local XYZ
endpoints (2 cm horizontally, 1 cm vertically), height in cm and atlas strip (0–8, bit 4
marks a gate leaf). Group 36 contains apron triangles. The survey uses a stable copy of
Okhtyrka's nine-strip fence atlas in `app/public/assets/survey/fences.webp`. The same segment
records feed the renderer and solid, non-breakable fence index; both leave with the tile.
Older packages without this layer remain supported.

### Street profiles

Urban `vegetation` rebuilds `yards`, and `yards` rebuilds `walks` last. After full analysis,
refresh the street edges against cached planting and driveway records alone with:

```sh
SURVEY_URBAN_DIR="$PWD/.survey/urban" bun run map:build poltava --only=walks
```

`walk_plan.py` matches the outer edges of the packed asphalt to OSM street sides near
building fronts. Check Old Podil in Poltava: the existing parallel path keeps a grass
verge; the opposite side can receive new paving. A mapped earth street such as Okhtyrska
in Sumy gets gravel shoulders, not concrete kerbs. Where nothing is mapped, a street of private
houses gets a gravel verge and an earth lane gets no profile. `walks` leaves the road surface as
it is (earth lanes are drawn by `roads`, see below). These are estimates, not a continuous
pedestrian routing network.

`art_walks.py` checks space against the tile, slopes, buildings, rail corridors, water,
trees and fences. It shortens spans across grade changes, narrows the profile or omits
it if necessary. Group 37 uses two sections per span, each eight little-endian uint16s:
road-edge XYZ and outer ground XYZ (2 cm horizontally, 1 cm vertically), kerb rise in cm
(10 or 0), profile (1 paving, 2 grass verge, 3 gravel). Keep `survey-walks.ts` in sync.
The renderer and wheel support use the same expanded triangles. A raised kerb over a
packed driveway fails verification. Packages without `walks` still load.

### Street signs, earth lanes, zebras and poles

```sh
SURVEY_URBAN_DIR="$PWD/.survey/urban" bun run map:build sumy --only=street,roads
```

With `SURVEY_URBAN_DIR` the `roads`, `street` and `signs` rules are planned together from the mapped
streets (`street_plan.py`, `art_streets.py`), so asking for one rebuilds all three. Once a package
has `signs`, rebuilding its streets without the variable is refused. Road geometry and building
outlines do not change. Everything here is an **estimate, not a surveyed fact**:

- `signs` (group 50): priority signs by the ranks of the game traffic, `no_entry` at the ends of
  one-way streets, signs at mapped crossings and near schools. They stand on the driver's right, off
  every road and never behind a fence; where there is no room the sign moves back or a little aside.
  Roads the package does not draw get none. Trees and bushes keep out of the 14 m in front of a face.
- `roads`: earth over narrow or unpaved lanes (group 51), no centre line there, and zebras at
  mapped crossings.
- `street`: poles along private streets, lamps along other built-up streets where OSM has none
  nearby, and benches beside some gates.

A sign record is eight uint16s: foot XYZ (2 cm horizontally, 1 cm vertically), face normal X and Z
(× 1000, shifted by 1), atlas cell, plate code and 0. `app/public/assets/survey/signs.webp` is a
static copy of the sign atlas drawn by the Okhtyrka generator. Keep `survey-signs.ts` in sync.

The pass writes `.survey/<target>/street-layout.json`. Audit it without pictures (needs shapely):

```sh
python tools/world-builder/map/generator/street_audit.py .survey/sumy/street-layout.json
```

The survey layout has no plots or trees, so only the findings about signs and lanes apply.
Yards, walks and water-side planting belong to `vegetation`: rebuild it too after changing the
street classes.
