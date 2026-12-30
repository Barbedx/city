import math
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from shapely import STRtree
from shapely.geometry import LineString, Polygon, box

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import building_grade  # noqa: E402
import village_halls as halls  # noqa: E402
import village_houses as vh  # noqa: E402
import village_yards as yards  # noqa: E402

CORNERS = [(0.0, 0.0), (10.0, 0.0), (10.0, 7.0), (0.0, 7.0)]


def road_at(z):
    return lambda x, _z: (x, z)


def build(corners=CORNERS, area=70.0, roads=road_at(30.0), blocked=lambda ring: False):
    return vh.build(corners, area, [10.0, 10.2, 10.1, 10.0], roads, blocked)


def door_outs(parts):
    """Outward normals of the walls that carry the door."""
    return [out for *_, out, uv in parts[vh.WALL] if int(uv[0][0]) // vh.KIND_STEP == vh.COTTAGE_DOOR]


class VillageHouses(unittest.TestCase):
    def test_grade_includes_the_middle_of_a_wall_and_extends_its_foundation(self):
        grades = building_grade.levels(CORNERS, lambda x, z: 16 if 3 < x < 7 and z == 0 else 10)
        self.assertEqual(grades, (10, 16))
        parts, top = vh.build(CORNERS, 70, grades, road_at(30), lambda ring: False, door=False)
        self.assertGreater(top, 18)
        self.assertLess(min(v[1] for t in parts[vh.CONCRETE] for v in t[:3]), 10)
        self.assertEqual(building_grade.floor(-4, -3.9), -4)

    def test_same_footprint_same_house(self):
        self.assertEqual(build(), build())

    def test_one_door_and_pitched_roof(self):
        parts, top = build()
        self.assertEqual(len(door_outs(parts)), 2)  # the two triangles of one wall
        self.assertTrue(any(name.startswith('roof_') for name in parts))
        self.assertGreater(top, 13.5)

    def test_door_faces_the_road_or_a_side_never_the_back(self):
        for x in range(0, 400, 37):
            corners = [(x + a, b) for a, b in CORNERS]
            parts, _ = build(corners, roads=road_at(30.0))
            self.assertGreaterEqual(door_outs(parts)[0][2], -0.01, x)

    def test_nothing_in_front_of_a_blocked_porch(self):
        free, _ = build()
        shut, _ = build(blocked=lambda ring: True)
        self.assertNotIn(vh.CONCRETE, shut)
        self.assertIn(vh.CONCRETE, free)

    def test_porch_is_outside_the_door_wall(self):
        parts, _ = build()
        nx, _, nz = door_outs(parts)[0]
        for tri in parts[vh.CONCRETE]:
            for x, _, z in tri[:3]:
                out = (x - 5.0) * nx + (z - 3.5) * nz
                self.assertGreaterEqual(out, (5.0 if abs(nx) > 0.5 else 3.5) - 0.01)

    def test_walls_are_wound_as_the_shader_reads_them(self):
        parts, _ = build()
        for p0, p1, p2, (nx, _, nz), uv in parts[vh.WALL]:
            for a, b, ua, ub in ((p0, p1, uv[0], uv[1]), (p1, p2, uv[1], uv[2])):
                along = (b[0] - a[0]) * nz - (b[2] - a[2]) * nx
                if abs(along) > 0.1:
                    self.assertGreater((ub[0] - ua[0]) * along, 0)

    def test_small_footprint_is_a_shed(self):
        parts, _ = build([(0, 0), (6, 0), (6, 4), (0, 4)], 24.0)
        self.assertNotIn(vh.WALL, parts)
        self.assertNotIn(vh.CONCRETE, parts)

    def test_stays_on_the_footprint_apart_from_eaves_and_porch(self):
        parts, _ = build()
        reach = box(-0.5, -0.5, 10.5, 7.5).buffer(vh.PORCH_DEPTH_M)
        for tris in parts.values():
            for tri in tris:
                for x, _, z in tri[:3]:
                    self.assertTrue(reach.covers(LineString([(x, z), (x, z)]).centroid))

    def test_only_villages_and_only_known_tags(self):
        villages = [{'id': 'v', 'x': 0, 'z': 0, 'radius': 100}]
        self.assertTrue(vh.wanted(villages, None, 5, 3))
        self.assertFalse(vh.wanted(villages, 'church', 5, 3))
        self.assertFalse(vh.wanted(villages, None, 500, 3))


class Plot(unittest.TestCase):
    ROAD = ((5.0, 20.0), (1.0, 0.0), 2.8)

    def test_fence_stands_between_house_and_asphalt_with_a_gate_gap(self):
        runs, gate = yards.plot_lines(CORNERS, self.ROAD, [])
        for line in runs + [gate]:
            for _, z in line.coords:
                self.assertLessEqual(z, 20.0 - 2.8 - yards.FENCE_BEHIND_ROAD_M + 0.01)
        for line in runs:
            self.assertLess(line.intersection(gate).length, 0.01)

    def test_house_far_from_the_road_has_no_fence(self):
        self.assertEqual(yards.plot_lines(CORNERS, ((5.0, 60.0), (1.0, 0.0), 2.8), []), (None, None))

    def test_neighbour_shares_the_room_between(self):
        neighbour = [(x + 16.0, z) for x, z in CORNERS]
        runs, _ = yards.plot_lines(CORNERS, self.ROAD, [neighbour])
        self.assertLessEqual(max(x for line in runs for x, _ in line.coords), 13.01)



class Painted(unittest.TestCase):
    def test_painted_surfaces_carry_coordinates(self):
        for x in range(0, 300, 23):
            parts, _ = build([(x + a, b) for a, b in CORNERS])
            for name, tris in parts.items():
                if '__' in name:
                    self.assertTrue(all(tri[4] for tri in tris), name)



class Orchard(unittest.TestCase):
    def test_trees_stand_behind_the_house_and_only_on_free_ground(self):
        trees = yards.orchard(5.0, 3.5, (5.0, 20.0), 4.0, lambda x, z: True)
        self.assertEqual(len(trees), yards.FRUIT_TREES)
        self.assertTrue(all(z < 3.5 - 4.0 for _, z, _ in trees))
        self.assertEqual(yards.orchard(5.0, 3.5, (5.0, 20.0), 4.0, lambda x, z: False), [])



L_SHAPE = Polygon([(0, 0), (30, 0), (30, 10), (12, 10), (12, 26), (0, 26)])


class Halls(unittest.TestCase):
    def test_l_shape_is_two_wings_inside_the_outline(self):
        parts = halls.wings(L_SHAPE)
        self.assertEqual(len(parts), 2)
        for corners in parts:
            self.assertLess(Polygon(corners).difference(L_SHAPE.buffer(0.1)).area, 0.5)
        self.assertGreater(sum(Polygon(c).area for c in parts), 0.95 * L_SHAPE.area)

    def test_what_a_large_footprint_is(self):
        self.assertEqual(halls.classify('ruins', 400, 30, 13, 20, False), 'ruin')
        self.assertEqual(halls.classify(None, 360, 30, 12, 25, True), 'flats')
        self.assertEqual(halls.classify(None, 900, 70, 13, 100, False), 'farm')
        self.assertEqual(halls.classify(None, 360, 22, 17, 20, False), 'shop')
        self.assertEqual(halls.classify(None, 900, 33, 30, 20, False), 'public')

    def test_every_kind_has_walls_and_winged_houses_one_door(self):
        for kind in ('flats', 'farm', 'shop', 'public', 'ruin'):
            parts, top, rects = halls.build(L_SHAPE, kind, [10.0] * 4, road_at(40.0))
            self.assertEqual(len(rects), 2, kind)
            self.assertGreater(top, 10.5, kind)
            self.assertEqual(any(n.startswith('roof') for n in parts), kind != 'ruin', kind)
        parts, _, _ = halls.build(L_SHAPE, 'house', [10.0] * 4, road_at(40.0))
        self.assertEqual(len(door_outs(parts)), 2)


class Fences(unittest.TestCase):
    def test_gate_leaves_swing_into_the_yard_and_leave_the_way_open(self):
        leaves = yards.open_gate(LineString([(0, 10), (3.2, 10)]), 1.0, 0.0)
        for leaf in leaves:
            self.assertLess(leaf.coords[1][1], 10)
        self.assertEqual({leaf.coords[0][0] for leaf in leaves}, {0.0, 3.2})

    GATE = LineString([(-20, 0), (-17, 0)])

    def joined(self, *fences, gate=GATE, taken=lambda line: False):
        fences = [LineString(points) for points in fences]
        return [tuple(round(v, 3) for v in p) for p in yards.join(0, STRtree(fences), fences, gate, taken).coords]

    def test_a_slit_at_the_fence_of_a_neighbour_closes(self):
        side = [(5.35, -4), (5.35, 9)]
        self.assertEqual(self.joined([(0, 0), (5, 0)], side), [(0, 0), (5.35, 0)])
        self.assertEqual(self.joined([(5, 0), (0, 0)], side), [(5.35, 0), (0, 0)])
        aside = [(5.3, 0.1), (9, 0.1)]
        self.assertEqual(self.joined([(0, 0), (5, 0)], aside), [(0, 0), (5.3, 0.1)])

    def test_an_opening_somebody_fits_through_stays(self):
        line = [(0, 0), (5, 0)]
        self.assertGreater(2 * yards.WALKER_M, yards.JOIN_M)
        self.assertEqual(self.joined(line, [(5.7, -4), (5.7, 9)]), line)
        self.assertEqual(self.joined(line, [(0, 0.4), (5, 0.4)]), line)       # beside it, not ahead
        side = [(5.35, -4), (5.35, 9)]
        self.assertEqual(self.joined(line, side, gate=LineString([(5, 0), (8, 0)])), line)
        self.assertEqual(self.joined(line, side, taken=lambda _: True), line)

    def test_a_leaf_along_a_fence_is_known(self):
        fences = [LineString([(0, 0), (0, 9)])]
        tree = STRtree(fences)
        self.assertTrue(yards.lies_on(LineString([(0.05, 0), (0.05, 1.6)]), tree, fences))
        self.assertFalse(yards.lies_on(LineString([(0, 0), (1.6, 0)]), tree, fences))

    def test_a_slit_at_the_end_of_a_fence_shuts_a_porch_in(self):
        porch = box(-1, 0, 1, 1)
        house = box(-4, -6, 4, 0)
        ring = [LineString([(-6, -8), (-6, 5)]), LineString([(-6, 5), (5.6, 5)]),
                LineString([(6, 5), (6, -8)]), LineString([(6, -8), (-6, -8)])]
        shut = yards.unreachable({0: porch}, [house], STRtree([house]), ring, lambda x, z: (0.0, 12.0))
        self.assertEqual(list(shut), [0])
        ring[1] = LineString([(-6, 5), (5.2, 5)])
        self.assertEqual(yards.unreachable({0: porch}, [house], STRtree([house]), ring,
                                           lambda x, z: (0.0, 12.0)), {})

    def test_no_fence_enters_the_drawn_box_of_a_house(self):
        """The outline has a notch at the street; the house is drawn as the whole rectangle."""
        outlines = [Polygon([(x, 0), (x + 10, 0), (x + 10, 5.5), (x + 8.5, 5.5), (x + 8.5, 7), (x, 7)])
                    for x in (0, 17, 34)]
        rects = [[(x, 0), (x + 10, 0), (x + 10, 7), (x, 7)] for x in (0, 17, 34)]
        houses = [{'corners': c, 'cx': c[0][0] + 5.0, 'cz': 3.5} for c in rects]
        village = [{'id': 'v', 'x': 20, 'z': 0, 'radius': 200}]
        road = LineString([(-60, 11.4), (100, 11.4)])
        _, rows = yards.dress(houses, outlines, [], village, [(road, 5.6)], [road.buffer(2.8)], lambda x, z: 0.0)
        self.assertGreater(len(rows), 4)
        for row in rows:
            for c in rects:
                self.assertLess(LineString([row[:2], row[2:]]).intersection(Polygon(c)).length, 1e-6)

    def test_no_fence_runs_across_the_gate_of_a_neighbour(self):
        """Three houses, one of them behind the gap between the others."""
        rects = [[(x, z), (x + 8, z), (x + 8, z + 7), (x, z + 7)] for x, z in ((0, 0), (9, -9), (12, 0))]
        houses = [{'corners': c, 'cx': c[0][0] + 4.0, 'cz': c[0][1] + 3.5} for c in rects]
        village = [{'id': 'v', 'x': 20, 'z': 0, 'radius': 200}]
        road = LineString([(-60, 24), (100, 24)])
        gates, open_gate = [], yards.open_gate
        with patch.object(yards, 'open_gate', lambda gate, *at: gates.append(gate) or open_gate(gate, *at)):
            _, rows = yards.dress(houses, [Polygon(c) for c in rects], [], village, [(road, 5.6)],
                                  [road.buffer(2.8)], lambda x, z: 0.0)
        self.assertEqual(len(gates), 3)
        for gate in gates:
            for row in rows:
                self.assertLess(gate.buffer(0.3, cap_style=2).intersection(LineString([row[:2], row[2:]])).length, 0.06)


class VillageGrade(unittest.TestCase):
    def test_final_outline_samples_both_ends_and_mid_wall(self):
        with self.assertRaisesRegex(ValueError, 'Buried building'):
            building_grade.check(CORNERS, lambda x, z: 14 if 3 < x < 7 else 10, 10, 13)
        with self.assertRaisesRegex(ValueError, 'Unsupported building'):
            building_grade.check(CORNERS, lambda x, z: 9 if x == 0 else 10, 10, 13)
        with self.assertRaisesRegex(ValueError, 'Missing ground'):
            building_grade.check(CORNERS, lambda x, z: math.nan, 10, 13)

    def test_ruins_still_need_ground(self):
        building_grade.check(CORNERS, lambda x, z: 10, 10, 10.5, ruin=True)
        with self.assertRaisesRegex(ValueError, 'Unsupported building'):
            building_grade.check(CORNERS, lambda x, z: 9, 10, 10.5, ruin=True)


if __name__ == '__main__':
    unittest.main()
