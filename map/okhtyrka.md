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

The audit also checks wall columns across Okhtyrka’s outer region and every streamed survey
tile, even outside settlements and away from roads. A missing ground sample, a gap over 10 cm
under the wall or its connected footing, or less than 1 m of exposed wall blocks the package.
Only mapped ruin edges can be lower, and they must still reach above ground. In the report,
`villageColumns` and `village:<name>` count sampled uprights, not houses. Settlement boundaries
or place radii affect reporting only; `wallColumns` includes isolated buildings too.
The `villages` summary lists centres on the map with no sampled walls under `empty`;
these are coverage gaps, not successful wall checks.

`.cache/quality.json` contains counts, representative coordinates grouped by tile and 20 m cell,
and fingerprints of the packages and validator. Each gate reruns the check. To see critical
markers in local `/build`, enable the issues layer with the matching world version installed.
For the two streamed regression sites run `bun test ./tests/browser/map-quality.test.ts`
from `app` under the shared heavy-job lock. Screenshots go to `app/tests/output/quality-*.png`.

## Street furniture: audit and review

The `data` step writes `street-layout.json` beside `data.json`: gates, signs, plates, poles, trees and parked
cars as numbers. `street_audit.py` reads it without pictures and names what is wrong street by street: a gate
that is blocked, a sign that looks away from the driver, paving in a lane too narrow for it.

```sh
python tools/world-builder/map/generator/street_audit.py .map-work/build/street-layout.json --street "Садова вулиця"
cd app
bun tools/street-review/plan.ts --before <old build> --after <new build> --out ../.cache/street-review/plan.json
bun tools/street-review/shoot.ts --plan ../.cache/street-review/plan.json --after /path/to/merged
bun tools/street-review/serve.ts        # http://127.0.0.1:41080/ : before and after, accept or reject
```

Priority signs come from `priority_signs.py`, with the ranks the traffic of the game uses
(`app/src/traffic/traffic-graph.ts`): change both together. Two local streets are equal and stand without signs.

The audit needs shapely from `requirements.txt`. A build folder for `plan.ts` holds `street-layout.json` and
`audit.json` (`street_audit.py --out`). Answers go to `.cache/street-review/decisions.json`; a rejected street
gets its own entry in `world/map/sources/streets/`.

## Compare a candidate without installing it

```sh
bun run map:inventory
flock /tmp/city-heavy.lock bun app/tools/things/plan-street.ts --map /path/to/merged --out /path/to/candidate/street.json
bun run map:diff /path/to/merged /path/to/candidate/street.json --inventory .cache/inventory.json
```

Use fresh output paths under the shared heavy-job lock. `--map` requires `--out`; without either
option the planner still writes the installed street plan. The preview uses the current checkout's
models, grounds and placement rules. The independent `world/map/measured/street-appearance.json`
registry pins paint and wear seeds for 4,988 reviewed placements. Matching uses model and packed
X/Z, not height or order. A moved object counts as new, except that a square tent keeps its
square's seed. New seeds are deterministic. The planner checks the registry checksum and never
updates it. To reproduce the reference, pipe the historical plan into `measure-appearance.ts` as
documented in its header, redirect to a temporary file and compare before accepting any change.

The baseline is the installed Okhtyrka and its local street plan, not necessarily the live site.
To compare two saved pairs, supply `--base <dir> --base-street <file>` together. Both plans must
match their package version. `--inventory` is optional and checks the baseline inputs before linking
direct observations (`evidence`) separately from other records in the same 25 m cell (`nearby`).
`--radius 1000` selects the centre summary around the baseline spawn in metres; it never filters the
full report. The centre uses the row anchor (first point for lines), not polygon intersection.

`.cache/map-diff.json` lists changes by stable ID where available. Without one, an exact model and
position or geometry is the key. A removal and addition need not mean a loss: `streetHints` suggests
unique reciprocal matches within 10 m without accepting them. `seedOnly` includes derived paint
changes; `paint` uses the current client's palette for both plans. `files` compares package bytes,
not visual equivalence. A successful run means the report was written, not that publication is safe.
