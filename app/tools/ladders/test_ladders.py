"""Run with python3 app/tools/ladders/test_ladders.py (requires NumPy)."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


def place(slot, left, right):
    # A 20 x 8 m flat-roof block. The road makes the east end the preferred wall.
    # Only the upper storey has an opening; the kit puts it 6 cm off the wall.
    u, v = (slot % 8 + 0.5) / 8, 1 - (slot // 8 + 0.5) / 8
    data = {
        'driveBuildings': [[-10, -4, 10, -4, 10, 4, -10, 4, 0, 12]],
        'driveBuildingParts': [],
        'driveRoads': [['residential', [[-18, -10], [-18, 10]], None]],
        'groups': [
            {'material': 'roof_flat', 'triangles': [[[0, 12, 0], [1, 12, 0], [0, 12, 1]]]},
            {'material': 'kit_atlas', 'uvs': [[[u, v]] * 3],
             'triangles': [[[10.06, 9, left], [10.06, 9, right], [10.06, 11, right]]]},
        ],
    }
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        source = folder / 'data.json'
        source.write_text(json.dumps(data))
        (folder / 'flat-roofs.json').write_text('[[0, 0, 0]]')
        (folder / 'roof-rooms.json').write_text('[]')
        subprocess.run([sys.executable, Path(__file__).with_name('ladders.py'), source, folder],
                       check=True, stdout=subprocess.DEVNULL)
        row, = json.loads((folder / 'ladders.json').read_text())
        return row[0] / 10, row[1] / 10


class LadderPlacement(unittest.TestCase):
    def test_rail_overlaps_upper_window_but_axis_does_not(self):
        x, z = place(21, 0.25, 1.9)
        self.assertEqual(x, 10)
        self.assertTrue(z <= 0.25 - 0.51 or z >= 1.9 + 0.51)

    def test_clear_gap_and_plain_wall_keep_centre(self):
        self.assertEqual(place(60, -2, -0.52), (10, 0))
        self.assertEqual(place(11, -4, 4), (10, 0))

    def test_glazed_end_uses_opposite_wall(self):
        self.assertEqual(place(23, -4, 4), (-10, 0))


if __name__ == '__main__':
    unittest.main()
