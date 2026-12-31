"""Fences stop at gates, walls and roads; neighbours share a corner; a ground is fenced along its own sides."""
import math
import sys
import unittest
from pathlib import Path

from shapely.geometry import LineString, Point, box

GENERATOR = Path(__file__).resolve().parent.parent / 'generator'
sys.path.insert(0, str(GENERATOR))
import fence_runs  # noqa: E402
from fence_runs import CLEAR_M, Obstacles, place_opening, share_corners  # noqa: E402

NOTHING = Obstacles([])


def front(x, z=0.0, out=(0.0, -1.0)):
    """A front fence 20 m long with a gate of 4 m in the middle."""
    return {'cx': x, 'cz': z, 'out': out, 'a': (x + 10, z), 'b': (x - 10, z),
            'gate_a': (x + 2, z), 'gate_b': (x - 2, z)}


class ObstaclesTest(unittest.TestCase):
    def test_a_free_line_stays_whole(self):
        self.assertEqual(NOTHING.clear((0, 0), (10, 0)), [((0, 0), (10, 0))])

    def test_a_wall_cuts_the_line_and_the_order_stays(self):
        (a, b), (c, d) = Obstacles([box(4, -1, 6, 1)]).clear((10, 0), (0, 0))
        self.assertEqual((a, d), ((10, 0), (0, 0)))
        self.assertAlmostEqual(b[0], 6 + CLEAR_M)
        self.assertAlmostEqual(c[0], 4 - CLEAR_M)

    def test_scraps_are_dropped(self):
        self.assertEqual(Obstacles([box(0.9, -1, 9.3, 1)]).clear((0, 0), (10, 0)), [])


class PlaceOpeningTest(unittest.TestCase):
    PIECES = [((0, 0), (6, 0)), ((9, 0), (10, 0)), ((14, 0), (20, 0))]

    def test_it_stays_where_it_is_wanted_or_moves_as_little_as_it_can(self):
        for wanted, start in ((1, 1), (5, 2), (9, 14), (30, 16)):
            self.assertEqual(place_opening(self.PIECES, (0, 0), 4, wanted), start)

    def test_no_piece_is_long_enough(self):
        self.assertIsNone(place_opening(self.PIECES, (0, 0), 7, 5))
        self.assertIsNone(place_opening([], (0, 0), 1, 5))


class SharedCornersTest(unittest.TestCase):
    def ends(self, *fronts, passages=NOTHING):
        fronts = list(fronts)
        share_corners(fronts, passages)
        return [(f['a'], f['b']) for f in fronts]

    def test_a_slit_between_neighbours_closes(self):
        (a, _), (_, b) = self.ends(front(0), front(22))
        self.assertEqual((a, b), ((11, 0), (11, 0)))

    def test_an_overlap_goes_too_and_the_order_does_not_matter(self):
        (a, _), (_, b) = self.ends(front(0), front(15, 1.0))
        self.assertEqual((a, b), ((7.5, 0.5), (7.5, 0.5)))
        (_, b), (a, _) = self.ends(front(15, 1.0), front(0))
        self.assertEqual((a, b), ((7.5, 0.5), (7.5, 0.5)))

    def test_the_pairs_are_told(self):
        self.assertEqual(share_corners([front(0), front(60), front(22)], NOTHING), [(0, 2)])

    def test_far_or_other_neighbours_stay(self):
        for other in (front(26), front(22, 5.0), front(22, 0.0, (0.0, 1.0))):
            self.assertEqual(self.ends(front(0), other)[0], ((10, 0), (-10, 0)))

    def test_a_path_between_the_plots_stays_open(self):
        path = Obstacles([LineString([(11, -20), (11, 20)])])
        self.assertEqual(self.ends(front(0), front(22), passages=path)[0], ((10, 0), (-10, 0)))

    def test_a_corner_never_enters_a_gate(self):
        for a, b in self.ends(front(0), front(3)):
            self.assertAlmostEqual(a[0] - b[0], 20)


class SportsFenceTest(unittest.TestCase):
    """The function of the stage itself, on flat ground."""

    def fence(self, yaw, road=None):
        text = (GENERATOR / 'stages/28_fences.py').read_text(encoding='utf-8')
        start = text.index('SPORTS_FENCE_H_M = ')
        panels, pillars = [], []
        namespace = {
            'math': math, 'fence_runs': fence_runs, 'fence_obstacles': Obstacles([road] if road else []), 'sports_fences': [],
            'nearest_road': lambda x, z: (abs(z + 100), None),
            'add_fence_post': lambda material, x, z, *_: pillars.append((x, z)),
            'add_fence_side': lambda ax, az, bx, bz, *_: panels.append(((ax, az), (bx, bz))),
        }
        exec(compile(text[start:], 'fence', 'exec'), namespace)
        namespace['add_sports_fence'](50.0, 20.0, math.cos(yaw), math.sin(yaw), 40.0, 25.0)
        return panels, pillars

    def test_every_panel_lies_on_the_edge_of_a_turned_ground(self):
        yaw = 2.8411
        panels, pillars = self.fence(yaw)
        c, s = math.cos(yaw), math.sin(yaw)
        ring = box(-40, -25, 40, 25).exterior
        for x, z in [p for panel in panels for p in panel] + [
                ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in panels]:
            local = Point((x - 50) * c + (z - 20) * s, -(x - 50) * s + (z - 20) * c)
            self.assertLess(ring.distance(local), 1e-6)
        # One entrance: the panels are one line whose only loose ends are the two pillars.
        ends = [p for panel in panels for p in panel]
        loose = [p for p in ends if sum(math.dist(p, q) < 1e-6 for q in ends) == 1]
        self.assertEqual(len(loose), 2)
        self.assertEqual(len(pillars), 2)
        for p in loose:
            self.assertLess(min(math.dist(p, q) for q in pillars), 1e-6)
        self.assertAlmostEqual(math.dist(*loose), 3.0)

    def test_a_road_across_the_ground_stays_free(self):
        road = box(60, -200, 66, 200)
        panels, _ = self.fence(0.0, road)
        self.assertTrue(panels)
        for panel in panels:
            self.assertGreater(LineString(panel).distance(road), CLEAR_M - 1e-3)

    def test_the_pillars_of_the_entrance_keep_off_a_road(self):
        road = box(45, -200, 51, 200)
        _, pillars = self.fence(0.0, road)
        self.assertEqual(len(pillars), 2)
        self.assertAlmostEqual(math.dist(*pillars), 3.0)
        for x, z in pillars:
            self.assertGreater(Point(x, z).distance(road), CLEAR_M - 1e-3)


class PlotFrontTest(unittest.TestCase):
    """The function of the stage itself: a plot at the origin, its street along x at z = -14."""

    def front(self, *obstacles, road_z=-14.0, sidewalks=(), **plot):
        text = (GENERATOR / 'stages/28_plots.py').read_text(encoding='utf-8')
        start, end = text.index('GATE_HALF = '), text.index('plot_fronts = ')
        road = {'width': 6.0}
        namespace = {
            'sign_positions': [], 'fence_runs': fence_runs, 'fence_obstacles': Obstacles(obstacles),
            'paved_sidewalks': list(sidewalks), 'STREET_FENCE_MIX': [],
            'nearest_road': lambda x, z, **_: (abs(z - road_z), road, x, road_z, 1.0, 0.0, 0),
            'street_fence_type': lambda *_: None, 'front_fence_type': lambda _: 'kit',
            'house_hash': lambda *_: 0.5, 'math': math, 'HOUSE_L': 10.0, 'HOUSE_W': 8.0,
        }
        exec(compile(text[start:end], 'plots', 'exec'), namespace)
        return namespace['plot_front']({'cx': 0.0, 'cz': 0.0, 'ux': 0.0, 'uz': 1.0, 'seed': 1, **plot})

    def gate(self, front):
        self.assertTrue(front['gated'])
        self.assertAlmostEqual(math.dist(front['gate_a'], front['gate_b']), 3.85)
        self.assertAlmostEqual(math.dist(front['wicket'], front['gate_mid']), 1.45)
        self.assertAlmostEqual(math.dist(front['gate_mid'], front['gate_b']), 1.45)
        return LineString([front['gate_a'], front['gate_b']])

    def test_the_front_faces_the_street_with_the_gate_in_the_middle(self):
        front = self.front()
        self.assertEqual(front['out'], (0.0, -1.0))
        for name in ('a', 'b', 'gate_a', 'gate_b', 'gate_mid'):
            self.assertAlmostEqual(front[name][1], -10.0)
        self.assertAlmostEqual(math.dist(front['a'], front['b']), 16.0)
        self.gate(front)
        self.assertAlmostEqual(front['gate_mid'][0], 0.0)

    def test_a_front_yard_too_shallow_has_no_front(self):
        self.assertIsNone(self.front(road_z=-9.0))

    def test_the_gate_of_a_simple_plot_is_in_line_with_the_door(self):
        front = self.front(simple=True, front=(0.0, -1.0), ux=1.0, uz=0.0)
        self.assertAlmostEqual(math.dist(front['a'], front['b']), 20.0)
        self.gate(front)
        self.assertAlmostEqual(front['gate_mid'][0], -1.7)

    def test_the_gate_moves_off_a_wall_and_the_ends_stay(self):
        wall = box(-1, -12, 3, -8)
        front, free = self.front(wall), self.front()
        gate = self.gate(front)
        self.assertGreater(gate.distance(wall), CLEAR_M - 1e-3)
        self.assertLess(gate.distance(wall), CLEAR_M + 1e-3)
        self.assertEqual((front['a'], front['b']), (free['a'], free['b']))
        self.assertTrue(LineString([front['a'], front['b']]).buffer(1e-6).covers(gate))

    def test_a_front_on_a_road_moves_towards_the_house_with_its_gate(self):
        road = box(-30, -20, 30, -8.6)
        front = self.front(road)
        self.assertGreater(self.gate(front).distance(road), CLEAR_M - 1e-3)
        self.assertAlmostEqual(front['cz'], -8.0)
        for name in ('a', 'b', 'gate_a', 'gate_b'):
            self.assertAlmostEqual(front[name][1], -8.0)
        # No nearer than 0.8 m to the wall, 5 m from the middle of the house.
        self.assertIsNone(self.front(box(-30, -20, 30, -5.0)))

    def test_a_front_that_moves_keeps_off_the_sidewalk_too(self):
        road, sidewalk = box(-30, -20, 30, -9.6), box(-30, -9.6, 30, -7.4)
        front = self.front(road, sidewalks=[sidewalk])
        self.assertAlmostEqual(front['cz'], -7.0)
        self.assertIs(self.gate(front).intersects(sidewalk), False)
        self.assertEqual(front['ground'].clear((0, -7.5), (5, -7.5)), [])
        self.assertIsNone(self.front(road, sidewalks=[box(-30, -9.6, 30, -5)]))

    def test_a_front_with_no_place_for_a_gate_stays_without_it(self):
        front = self.front(box(-5, -12, -3, -4), box(1, -12, 5, -4))
        self.assertFalse(front['gated'])
        self.assertAlmostEqual(math.dist(front['a'], front['b']), 16.0)


if __name__ == '__main__':
    unittest.main()
