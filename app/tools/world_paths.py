"""Find the map modules for City authoring commands."""
import os
from pathlib import Path

CITY = Path(__file__).resolve().parents[2]
WORLD_BUILDER = Path(os.environ.get('WORLD_BUILDER_ROOT', CITY / 'tools/world-builder')).resolve()
WORLD = Path(os.environ.get('WORLD_ROOT', CITY / 'world')).resolve()
