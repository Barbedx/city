#!/usr/bin/env bash
set -euo pipefail
export CITY_ROOT=$(cd "$(dirname "$0")/.." && pwd)
case ${1:-} in
  poltava|sumy|survey|survey:*) exec "$CITY_ROOT/map/survey/build.sh" "$@" ;;
esac
BUILDER=${WORLD_BUILDER_ROOT:-$CITY_ROOT/../world-builder}
if [[ -z ${WORLD_BUILDER_ROOT:-} && ! -x "$BUILDER/map/build.sh" ]]; then
  BUILDER="$CITY_ROOT/../../world-builder"
fi
if [[ ! -x "$BUILDER/map/build.sh" ]]; then
  echo "Set WORLD_BUILDER_ROOT to an Okhtyrka World Builder checkout: $BUILDER" >&2
  exit 2
fi
BUILDER=$(cd "$BUILDER" && pwd)
export WORLD_ROOT=$(realpath -m "${WORLD_ROOT:-$BUILDER/../world}")
export MAP_WORK=${MAP_WORK:-$CITY_ROOT/.map-work}
case ${1:-} in
  edit) shift; exec python3 -B "$BUILDER/map/generator/edits.py" add "$@" ;;
esac
exec "$BUILDER/map/build.sh" "$@"
