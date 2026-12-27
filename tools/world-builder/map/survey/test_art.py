"""Regression checks for the artwork pass, with a small synthetic survey tile."""

import json
import struct
import tempfile
import unittest
from pathlib import Path

import numpy as np
import shapely as s

from art_rules import roads
from art_surface import backdrop, plan, SCALE
from beautify import build, pack, MATERIALS
from road_clearance import LAYERS


def rectangle(left, top, right, bottom, y):
    a, b, c, d = (left, y, top), (right, y, top), (right, y, bottom), (left, y, bottom)
    return np.array([[a, b, c], [a, c, d]], dtype=float)


def tile_layers():
    layers = {name: np.empty((0, 3, 3)) for name in LAYERS}
    layers["ground"] = rectangle(100, 315, 300, 425, 99)
    layers["road"] = rectangle(105, 362, 277, 374, 100)
    return layers


class SurveyArtTest(unittest.TestCase):
    def test_backdrop_keeps_outside_the_surveyed_road_and_ground(self):
        layers = tile_layers()
        underlay = []
        decoration = backdrop(layers, (0, 0), lambda x, z: np.full_like(x, 99), underlay)
        self.assertGreater(len(decoration), 100)
        self.assertTrue(underlay)
        self.assertLess(np.max(np.array(underlay)[:, :, 1]), 100)
        drawn = s.union_all(plan(decoration), grid_size=0.02)
        for layer in ("ground", "road"):
            overlap = s.intersection(drawn, s.union_all(plan(layers[layer])), grid_size=0.02)
            self.assertAlmostEqual(s.area(overlap), 0)

    def test_paint_is_on_the_encoded_deck_and_never_on_the_shoulder(self):
        result = roads(tile_layers(), (0, 0), [(120, 368, 1, 0, 128, 368, 0, False)])
        paint = np.asarray(result[9])
        self.assertGreater(len(paint), 0)
        self.assertTrue(np.all(paint[:, :, 1] > 100))
        self.assertTrue(s.union_all(plan(tile_layers()["road"])).covers(s.union_all(plan(paint))))

    def test_selected_rule_keeps_geometry_and_previous_artwork(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            package = root / "map"
            package.mkdir()
            raw = b''.join(
                struct.pack("<I", len(tris) * 3) + np.rint(tris * SCALE).astype("<u2").tobytes()
                for tris in tile_layers().values()
            )
            tile = package / "0_0.bin"
            tile.write_bytes(raw)
            (package / "index.json").write_text(json.dumps({"tiles": ["0_0"], "route": [[100, 368], [200, 368]]}))
            build(package, root, ("buildings",))
            manifest = package / "art" / "index.json"
            before = json.loads(manifest.read_text())
            build(package, root, ("vegetation",))
            self.assertEqual(tile.read_bytes(), raw)
            self.assertEqual(json.loads(manifest.read_text())["rules"]["buildings"], before["rules"]["buildings"])
            rebuilt = manifest.read_bytes()
            build(package, root, ("vegetation",))
            self.assertEqual(manifest.read_bytes(), rebuilt)

    def test_pack_keeps_the_record_size(self):
        kind = next(iter(MATERIALS["roads"]))
        data = pack("roads", {kind: rectangle(0, 0, 1, 1, 101)})
        self.assertEqual(len(data), 8 + 6 * 6)
        self.assertEqual(struct.unpack_from("<II", data), (kind, 6))


if __name__ == "__main__":
    unittest.main()
