# World

[Agent guide](AGENTS.md) · [Task index](agent.json) · [llms.txt](llms.txt)

Map inputs, contracts and district review for [City](https://github.com/vovche/city).

- [Okhtyrka data and authoring guide](map/AGENTS.md)
- [Road review pilot](map/review/README.md) — compare two editor sessions, check adjacent districts, export SVG.
- [Survey specification](map/survey/README.md) — find the inputs and verify the 1 km Poltava and Sumy survey packages.
- [City editing format](map/edits.md) — upstream reference. Build commands in that reference run in City.
- [World Builder](https://github.com/vovche/world-builder) — residential frontage suggestions.

Run with Python 3.10+ from the repository root.

```sh
python3 -B map/tests/test_world_review.py
python3 -B map/generator/world_review.py map/review/before.edits map/review/after.edits --svg review.svg
python3 -B map/survey/check.py validate-target map/survey/targets/sumy.json
```

The examples use synthetic identities. The review library expects a trusted caller and does not control GitHub access. World owns the Okhtyrka map inputs and the Poltava and Sumy survey inputs. World Builder
generates the packages and City consumes them.
