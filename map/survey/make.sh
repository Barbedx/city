#!/usr/bin/env bash
# Compatibility entry point for City developers.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
BUILDER=${WORLD_BUILDER_ROOT:-$ROOT/../world-builder}
if [[ -z "${WORLD_BUILDER_ROOT:-}" && ! -x "$BUILDER/map/survey/make.sh" ]]; then
  BUILDER="$ROOT/../../world-builder"
fi
if [[ ! -x "$BUILDER/map/survey/make.sh" ]]; then
  echo "Set WORLD_BUILDER_ROOT to a World Builder checkout with the survey generator: $BUILDER" >&2
  exit 2
fi
BUILDER=$(cd "$BUILDER" && pwd)
export WORLD_ROOT=${WORLD_ROOT:-$BUILDER/../world}
if [[ ${2:-} == --check ]]; then
  if [[ ! -f "$WORLD_ROOT/map/survey/sources.lock.json" ]]; then
    echo "Set WORLD_ROOT to a World checkout with the survey inputs: $WORLD_ROOT" >&2
    exit 2
  fi
  (cd "$WORLD_ROOT" && sha256sum --check "$ROOT/map/survey/packages.sha256")
fi
export SURVEY_DATA=${SURVEY_DATA:-$ROOT/.survey}
exec "$BUILDER/map/survey/make.sh" "$@"
