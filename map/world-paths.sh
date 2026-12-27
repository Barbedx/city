# Shared defaults for the City map entry points.
export CITY_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
export WORLD_BUILDER_ROOT=$(realpath -m "${WORLD_BUILDER_ROOT:-$CITY_ROOT/tools/world-builder}")
export WORLD_ROOT=$(realpath -m "${WORLD_ROOT:-$CITY_ROOT/world}")
