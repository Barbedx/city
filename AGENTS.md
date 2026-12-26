# World Builder

Python 3.10+ standard library. Run commands from the root. [agent.json](agent.json) maps each task to its files. This library proposes placements. City owns the interactive editor and world rebuild.

## Start

Read the input notes in [README.md](README.md). Run `python3 -B suggest.py example.json` for JSON evidence and pending decisions. Supply all relevant roads and occupied rings, including nearby obstacles and current edits. Coordinates use metres in the City x,z plane.

## Changes

- Placement — preserve deterministic IDs and results under input reordering and road reversal. Test any changed spacing and clearance thresholds on both sides of a street. Confidence estimates nearby context only.
- Geometry — test intersections, concave footprints, invalid coordinates and boundary distances. Keep proposal corners consistent with yaw and dimensions after City import.
- Review — preserve pending and rejected decisions. Only explicit acceptance permits export. Reserve existing edit IDs and reject stale or unknown decisions. An overlay is partial. Merge it with the complete session before City import to avoid unintended deletions.

## Finish

Run `./check`. With a trusted City checkout, run `CITY_ROOT=/path/to/city ./check` to exercise the real import stage. Report a skipped integration test separately. Include a reproducible input and expected change for heuristic updates.
