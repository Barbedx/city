#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/world-paths.sh"
case ${1:-} in
  poltava|sumy|survey|survey:*) exec "$CITY_ROOT/map/survey/build.sh" "$@" ;;
esac
BUILDER=$WORLD_BUILDER_ROOT
if [[ ! -x "$BUILDER/map/build.sh" ]]; then
  echo "World Builder entry point missing: $BUILDER/map/build.sh" >&2
  exit 2
fi
export MAP_WORK=${MAP_WORK:-$CITY_ROOT/.map-work}
case ${1:-} in
  edit) shift; exec python3 -B "$BUILDER/map/generator/edits.py" add "$@" ;;
esac
exec "$BUILDER/map/build.sh" "$@"
