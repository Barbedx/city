import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import terrain_tin

CELLS, INNER, TOLERANCE = 64, (24, 40), 0.5


def hills(x, z):
    return 8 * math.sin(x / 7) * math.cos(z / 9) + (3 if x > 50 else 0)


class TerrainTin(unittest.TestCase):
    def setUp(self):
        self.real = [[hills(x, z) for x in range(CELLS + 1)] for z in range(CELLS + 1)]
        self.heights = [row[:] for row in self.real]
        self.terrain = terrain_tin.simplify(self.heights, 1.0, CELLS / 2, INNER, lambda x, z: TOLERANCE)
        self.triangles = list(self.terrain.triangles(0, 0, CELLS))

    def test_mesh_is_watertight_outside_the_city(self):
        edges = {}
        area = 0
        for a, b, c in self.triangles:
            twice = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            self.assertGreater(twice, 0)
            area += twice / 2
            for edge in ((a, b), (b, c), (c, a)):
                edges[edge] = edges.get(edge, 0) + 1
        side = INNER[1] - INNER[0]
        self.assertEqual(area, CELLS ** 2 - side ** 2)
        open_edges = [(p, q) for p, q in edges if (q, p) not in edges]
        for p, q in open_edges:
            outer = any(p[k] == q[k] and p[k] in (0, CELLS) for k in (0, 1))
            city = any(p[k] == q[k] and p[k] in INNER for k in (0, 1))
            self.assertTrue(outer or city, (p, q))
            if city and not outer:
                self.assertEqual(abs(p[0] - q[0]) + abs(p[1] - q[1]), 1)

    def test_grid_lies_on_the_mesh_and_close_to_the_data(self):
        for a, b, c in self.triangles:
            det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            for x in range(min(a[0], b[0], c[0]), max(a[0], b[0], c[0]) + 1):
                for z in range(min(a[1], b[1], c[1]), max(a[1], b[1], c[1]) + 1):
                    u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (z - a[1])) / det
                    v = ((b[0] - a[0]) * (z - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
                    if u < 0 or v < 0 or u + v > 1:
                        continue
                    ha, hb, hc = (self.heights[p[1]][p[0]] for p in (a, b, c))
                    self.assertAlmostEqual(ha + u * (hb - ha) + v * (hc - ha), self.heights[z][x], delta=0.003)
        worst = max(abs(p - q) for r, s in zip(self.real, self.heights) for p, q in zip(r, s))
        self.assertLessEqual(worst, 2 * TOLERANCE)
        self.assertLess(len(self.triangles), 2 * (CELLS ** 2 - (INNER[1] - INNER[0]) ** 2))


if __name__ == '__main__':
    unittest.main()
