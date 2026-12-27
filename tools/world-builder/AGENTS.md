# World Builder

Python 3.10+ standard library. Run commands from the root. [agent.json](agent.json) maps each task to its files. The frontage library proposes placements. The survey builder needs Python 3.12 and the pinned dependencies under map/. City owns the editor. This checkout also assembles the Okhtyrka map from World inputs.

## Start

Read the input notes in [README.md](README.md). Run `python3 -B suggest.py example.json` for JSON evidence and pending decisions. Supply all relevant roads and occupied rings, including nearby obstacles and current edits. Coordinates use metres in the City x,z plane.

## Changes

- Placement — preserve deterministic IDs and results under input reordering and road reversal. Test any changed spacing and clearance thresholds on both sides of a street. Confidence estimates nearby context only.
- Geometry — test intersections, concave footprints, invalid coordinates and boundary distances. Keep proposal corners consistent with yaw and dimensions after City import.
- Review — preserve pending and rejected decisions. Only explicit acceptance permits export. Reserve existing edit IDs and reject stale or unknown decisions. An overlay is partial. Merge it with the complete session before City import to avoid unintended deletions.

## Survey

Use `map/survey/make.sh <target> --check` with the World checkout set through `WORLD_ROOT`.
Use the shared `HEAVY_LOCK` for full builds. World owns source inputs, route manifests,
road profiles, the format verifier and output locks.
Both targets always run `map/survey/beautify.py` after geometry verification. Use
`--only=land,roads,buildings,vegetation,fields,street` to select rules for a visual-only change
over an existing package. Use the City `map:build` entry point to install the result.

## Finish

Run `./check`. This includes an integration test of the Okhtyrka edit import stage. Include a reproducible input and expected change for heuristic updates.
