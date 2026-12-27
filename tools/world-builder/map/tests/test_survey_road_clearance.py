"""The asphalt must survive clipping and must still be clear after binary encoding."""
import struct
import sys
from pathlib import Path

import numpy as np
import pytest
import shapely as s

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "survey"))
from check_road import check_tile
from road_clearance import LAYERS, open_asphalt


def write_tile(path, layers):
    with path.open("wb") as out:
        for name in LAYERS:
            xyz = layers.get(name, np.empty((0, 3)))[:, [0, 2, 1]]
            out.write(struct.pack("<I", len(xyz)))
            out.write(np.rint(xyz * [50, 100, 50]).astype("<u2").tobytes())


def test_clearance_survives_tile_quantisation(tmp_path):
    road = np.array([[4, 3, 10], [8, 3, 10], [4, 7, 10]], dtype=float)
    water = np.array([[1, 1, 15], [12, 1, 16], [1, 12, 17]], dtype=float)
    wall = np.array([[2, 4, 10], [9, 4, 10], [9, 4, 20]], dtype=float)
    layers = {"road": road, "water": water, "house": wall}
    path = tmp_path / "0_0.bin"

    write_tile(path, layers)
    with pytest.raises(ValueError, match="intersects the projected asphalt"):
        check_tile(path)

    result = open_asphalt(layers)
    write_tile(path, result)
    assert check_tile(path).equals(s.Polygon(road[:, :2]))
    assert np.array_equal(result["road"], road)
    assert len(result["water"]) > 0
    assert len(result["house"]) == 0
