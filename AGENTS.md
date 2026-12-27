# city

Browser game «Місто-герой»: the city of Okhtyrka to drive and walk, fly over, and edit. Babylon.js,
static files; the game never depends on `server/`. Live address: https://city.lyshenko.com. Rated 14+: action-game conflict is fine, no gore,
no real people's names; child characters are never hurt.

| Folder     | What                                                                                    |
| ---------- | --------------------------------------------------------------------------------------- |
| `app/`     | the game and the map editor (Vite, TypeScript); rules in [app/AGENTS.md](app/AGENTS.md) |
| `map/`     | City map commands and package locks; [map/AGENTS.md](map/AGENTS.md) |
| `world/` | map inputs, editor edits, references and authored assets |
| `tools/world-builder/` | generators and build checks for the committed map inputs |
| `packages/cars/`, `packages/humans/` | standalone playgrounds served at `/cars` and `/humans` |
| `server/`  | Cloudflare Worker `city-server`: statistics, rooms, chat; runs alone in an emulated runtime ([server/README.md](server/README.md)) |
| `scripts/` | `dev`, `check`, map download and upload; `offline.ts` is the `--offline` switch          |
| `deploy/`  | release script and the Caddy site of the VPS; `deploy/fly/`: the copy on Fly.io         |

The built Okhtyrka map (about 0.9 GB with the art library) is not in git: `map.lock.json` pins it, GitHub Releases hold it. World owns its source data, and World Builder runs the [Okhtyrka build](map/okhtyrka.md). The [Poltava and Sumy survey packages](map/survey/README.md) are built from World inputs by World Builder.

## Task → where → how to verify

| Task                                                   | Where                                                             | Verify                                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------ |
| Move, delete, add houses, roads, trees, fences, zones  | draw in `/build`, save, `bun run map:edit <file> <name>`          | `bun run check`; the result shows after `map:build`          |
| Missing road, building, parking, street rule, sports   | one JSON file in `world/map/sources/<kind>/`                            | same                                                         |
| Landmark model                                         | `world/map/assets/<group>/<id>/` ([assets.md](map/assets.md), [CONTRIBUTING.md](CONTRIBUTING.md)) | `python3 tools/world-builder/map/generator/assets.py --check`                    |
| NB3 materials and models, photo wall tiles            | [map/art-sources.md](map/art-sources.md)                          | repack and compare with `map.lock.json`                      |
| How houses, roads, trees are generated                 | `tools/world-builder/map/generator/stages/NN_*.py`                                    | `bun run map:check`, then `map:build` and look               |
| Driving, walking, traffic, streaming                   | `app/src/drive`, `game`, `traffic`, `destruction`, `app`          | `bun run check`, then `/drive`                               |
| Look: materials, light, sky, LOD                       | `app/src/render`                                                  | `check` + a screenshot (`bun run --cwd app shots`), look     |
| Map editor                                             | `app/src/build` ([city-builder.md](app/docs/city-builder.md))     | `check` + `bun test ./tests/browser/city-builder.test.ts`    |
| Start screen, loading screen                           | `app/src/start`, `app/src/ui/overlay.ts`                          | `check` + `bun test ./tests/browser/modes.test.ts`           |
| Settings, Escape dashboard, HUD                        | `app/src/ui/dashboard`, `app/src/ui/hud-regions.ts`               | `check` + `bun test ./tests/browser/hud-layout.test.ts`      |
| Statistics: what is counted, the report `/stats`       | `app/src/stats`, `app/src/app/play-stats.ts`, `server/src`        | `bun run check`; nothing is sent while `STATS_URL` is empty  |
| Server alone: routes, rooms, chat, objects              | `server/src`, `server/local` ([server/README.md](server/README.md)) | `bun run check:server`; `bun run dev:server` on :41063        |
| Client alone, without internet                          | `scripts/dev.ts`, `scripts/offline.ts`, `app/src/stats/address.ts`, `app/src/net/room-link.ts` | `bun run dev:offline`: no request leaves the machine |
| Addresses, headers, release                            | `deploy/`, `app/vite.config.ts`                                   | `bun run deploy --dry-run`                                   |

Browser tests run in `app/`.

## Commands

```bash
bun run dev            # clean clone -> http://localhost:41060/ (installs, downloads the map, starts Vite)
bun run dev:offline    # the game with no internet and no server: installs/downloads nothing, page calls nobody
bun run dev:server     # the Worker alone on http://localhost:41063/ in server/local (emulated Cloudflare runtime)
bun run check          # format, types, unit tests, map sources; under 20 s; green before every commit
bun run check:client   # the same without the server;  bun run check:server: the server without the game
bun run test:client   # app unit tests;  bun run test:server: server tests;  bun run test:browser: headless Chrome
bun run build && bun run preview   # production build on http://localhost:41061/
bun run map:build      # rebuild and install from World using World Builder (needs uv and Blender 5.3)
bun run map:publish    # upload the local map, rewrite map.lock.json; then commit it
bun run map:status     # does the local map match map.lock.json?
bun run sources:pull   # originals of the generated art (1.9 GB), only to change it: map/art-sources.md
bun run deploy         # ship to the VPS; ONLY when the owner asks. --dry-run, --rollback
gh release create vX.Y.Z   # same, from GitHub Actions (.github/workflows/deploy.yml); ONLY when the owner asks
```

## Rules

- Heavy jobs (map build, browser tests, Blender, texture encoding) run one at a time per machine: agree on
  one lock file and wrap them in `flock <lock file> <command>`.
- The game never needs the server to run, the server never needs the game: keep each `dev`/`test`/`check`
  working alone (`README.md` → «Розробка»). `--offline` or `CITY_OFFLINE=1` means no install, no download,
  no call outside; a new outside integration names its switch (`VITE_*`, `TG_*`) and its default must be
  "off" offline.
- Text for players is Ukrainian; code, comments and commits are English.
- Contributor guides written in English must have a Ukrainian version. Update both versions in the same change.
- A visible change needs a screenshot that you looked at.
- `map:publish`, `sources:publish` and `deploy` publish to the outside: only on the owner's word.
- A push to `main` puts the game on Fly.io (`.github/workflows/deploy-fly.yml`, setup in its header) once the
  repository variable `FLY_APP` exists. The VPS stays manual.
- Files stay under about 300 lines with one responsibility. History lives in git, not in documents.
