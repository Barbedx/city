#!/usr/bin/env bash
# Analyse the pinned local extracts only. No DEMs, generated tiles or service access required.
set -euo pipefail
source "$(dirname "$0")/../world-paths.sh"
data=${SURVEY_DATA:-"$CITY_ROOT/.survey"}
lock=${HEAVY_LOCK:-"$CITY_ROOT/../work/heavy.lock"}
mkdir -p "$data" "$(dirname "$lock")"
if [[ $# = 0 || $1 == --* ]]; then set -- survey "$@"; fi
exec flock "$lock" uv run --offline -q --no-project --python 3.12 \
  --with-requirements "$WORLD_BUILDER_ROOT/map/poltava/requirements.txt" \
  python -B "$WORLD_BUILDER_ROOT/map/survey/urban.py" --world "$WORLD_ROOT" --out "$data/urban" "$@"
