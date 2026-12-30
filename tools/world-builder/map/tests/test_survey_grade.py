import sys
import unittest
from pathlib import Path

import numpy as np
from shapely.geometry import box

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'survey'))
from survey_grade import roof_height  # noqa: E402


class SurveyGrade(unittest.TestCase):
    def test_keeps_existing_clearance(self):
        self.assertEqual(roof_height(box(-6, 0, 6, 4), 4, lambda x, z: x * 0 + 10, 25), 14)

    def test_ridge_between_corners_on_tile_seam(self):
        def ridge(x, z):
            return np.where(x == -1000, 22, 10)

        self.assertAlmostEqual(roof_height(box(-1010, 0, -990, 4), 4, ridge, 25), 24.4)

    def test_invalid_ground_blocks_generation(self):
        with self.assertRaisesRegex(ValueError, 'Missing building grade'):
            roof_height(box(1, 2, 5, 8), 4, lambda x, z: x * np.nan, 25)
