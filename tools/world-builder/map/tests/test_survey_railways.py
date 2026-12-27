from pathlib import Path
import sys

import numpy as np
import shapely as s

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "survey"))
from art_railways import Tracks, geometry
from rail_crossings import classify


def rectangle(x0, z0, x1, z1):
    a, b, c, d = (x0, 100, z0), (x1, 100, z0), (x1, 100, z1), (x0, 100, z1)
    return np.array([[a, b, c], [a, c, d]], dtype=float)


def test_rails_follow_the_ground_but_leave_the_asphalt_open():
    asphalt = rectangle(48, 0, 52, 100)
    layers = {
        "ground": rectangle(0, 0, 100, 100),
        "road": asphalt,
        "bridge": np.empty((0, 3, 3)),
        "path": np.empty((0, 3, 3)),
    }
    ways = s.STRtree([s.LineString([(0, 50), (100, 50)])])
    art = geometry(layers, (0, 0), Tracks(ways, [[]]))
    for kind, elevation in ((32, 100.055), (33, 100.13)):
        vertices = np.array(art[kind]).reshape(-1, 3, 3)
        assert len(vertices)
        assert np.allclose(vertices[:, :, 1], elevation)
        projection = s.union_all(s.polygons(vertices[:, :, [0, 2]]))
        assert s.intersection(projection, s.box(48, 0, 52, 100)).area == 0
        assert projection.covers(s.Point(25, 50.76))
        assert projection.covers(s.Point(25, 49.24))
        if kind == 33:
            assert not projection.covers(s.Point(25, 50))


def test_crossing_classification_requires_compatible_osm_evidence():
    assert classify({}, {}, True, True) == ("level_crossing", None)
    assert classify({}, {}, True, False) == ("unknown", None)
    assert classify({}, {}, False, True) == ("unknown", None)
    assert classify({"bridge": "yes"}, {}, False, False) == ("bridge", "road")
    assert classify({"bridge": "no"}, {"bridge": "yes"}, False, False) == ("bridge", "rail")
    assert classify({}, {"tunnel": "yes", "layer": "-1"}, False, False) == ("tunnel", "road")
    assert classify({"layer": "1"}, {"layer": "0"}, False, False) == ("separated_layers", "road")
    assert classify({"bridge": "yes"}, {}, True, True) == ("conflict", None)
    assert classify({"bridge": "yes", "layer": "-1"}, {}, False, False) == ("conflict", None)
    assert classify({"layer": "wrong"}, {}, False, False) == ("conflict", None)


def test_a_confirmed_crossing_has_flush_rails_and_a_rail_bridge_has_clearance():
    layers = {
        "ground": rectangle(0, 0, 100, 100),
        "road": rectangle(48, 0, 52, 100),
        "bridge": np.empty((0, 3, 3)),
        "path": np.empty((0, 3, 3)),
    }
    ways = s.STRtree([s.LineString([(0, 50), (100, 50)])])
    level = Tracks(ways, [[{"kind": "level_crossing", "upper": None, "x": 50, "z": 50}]])
    art = geometry(layers, (0, 0), level)
    assert any(np.isclose(row[1], 100.025) and 48 <= row[0] <= 52 for row in art[33])
    upper = Tracks(ways, [[{"kind": "bridge", "upper": "rail", "x": 50, "z": 50}]])
    art = geometry(layers, (0, 0), upper, lambda x, z: np.full_like(x, 100))
    assert any(row[1] >= 106 and 46 <= row[0] <= 54 for row in art[33])
