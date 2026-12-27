"""Locations shared by the Okhtyrka generators and their tools."""
import os
from pathlib import Path

BUILDER_ROOT = Path(__file__).resolve().parents[2]
WORLD_MAP = Path(os.environ.get("WORLD_ROOT", BUILDER_ROOT.parents[1] / "world")).resolve() / "map"
CITY_ROOT = Path(os.environ["CITY_ROOT"]).resolve() if os.environ.get("CITY_ROOT") else None
ART_SOURCES = Path(os.environ.get("ART_SOURCES", (CITY_ROOT or BUILDER_ROOT) / ".sources"))
