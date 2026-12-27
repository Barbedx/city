# World

Read [agent.json](agent.json) for task-specific paths. Python 3.10+ standard library. Run commands from the repository root. City owns the editor. World Builder builds Okhtyrka and the survey targets from this checkout. See [Okhtyrka map data](map/AGENTS.md).

## Road review

- Read [pilot rules](map/review/README.md) before changing geometry, IDs, permissions or revisions. The synthetic district policy is a fixture. Coordinates are metres, +x east and +z south.
- Preview a change with `python3 -B map/generator/world_review.py map/review/before.edits map/review/after.edits`. Append `--svg PATH` with a fresh output filename for a visual diff.
- Keep proposal generation read-only. Authorization uses verified identities, policy and current base from the caller. Require edit grants and independent approvals for every affected district. Bind approvals to the exact revision. The CLI cannot enforce GitHub permissions.
- Cover old and new geometry, margin, moved and deleted roads, shared seam vertices, stale votes and unauthorized edits. Run `python3 -B map/tests/test_world_review.py`. Exercise imports only in temporary directories.

## Survey

Read [survey instructions](map/survey/README.md) and [format](map/survey/SPEC.md) for new targets or coordinate changes. Keep targets aligned with the schema and verifier. Use `verify-package` on built data when available. Targets alone prove only manifest validity.

## Finish

Run `./check`. Report which targets and any built tiles you verified. Keep captured review data, real identities, generated previews and built survey tiles outside the commit.
