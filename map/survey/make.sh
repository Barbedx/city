#!/usr/bin/env bash
# Compatibility entry point for City developers.
set -euo pipefail
source "$(dirname "$0")/../world-paths.sh"
ROOT=$CITY_ROOT
BUILDER=$WORLD_BUILDER_ROOT
if [[ ! -x "$BUILDER/map/survey/make.sh" ]]; then
  echo "World Builder survey entry point missing: $BUILDER/map/survey/make.sh" >&2
  exit 2
fi
if [[ ${2:-} == --check ]]; then
  if [[ ! -f "$WORLD_ROOT/map/survey/sources.lock.json" ]]; then
    echo "Set WORLD_ROOT to a World checkout with the survey inputs: $WORLD_ROOT" >&2
    exit 2
  fi
  (cd "$WORLD_ROOT" && sha256sum --check "$ROOT/map/survey/packages.sha256")
fi
export SURVEY_DATA=${SURVEY_DATA:-$ROOT/.survey}
exec "$BUILDER/map/survey/make.sh" "$@"
