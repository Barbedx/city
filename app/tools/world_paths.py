"""Find the map checkouts for City authoring commands."""
import os
from pathlib import Path

CITY = Path(__file__).resolve().parents[2]
ADJACENT = CITY.parent / 'world-builder'
DEFAULT_BUILDER = ADJACENT if (ADJACENT / 'map/build.sh').is_file() else CITY.parent.parent / 'world-builder'
WORLD_BUILDER = Path(os.environ.get('WORLD_BUILDER_ROOT', DEFAULT_BUILDER)).resolve()
WORLD = Path(os.environ.get('WORLD_ROOT', WORLD_BUILDER.parent / 'world')).resolve()
