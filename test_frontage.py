import hashlib
import json
import math
from pathlib import Path
import os
import runpy
from types import SimpleNamespace
import unittest

from footprint_geometry import ring_distance, ring_segment_distance
from frontage import SOURCE, suggest_frontage
from suggest import preview
from review import export_accepted, review_suggestions

ROAD = ['residential', [[0, 0], [60, 0]], 'osm/42']
OCCUPIED = [[[-7, 8], [1, 8], [1, 18], [-7, 18]]]


def square(left, low, right, high):
    return ((left, low), (right, low), (right, high), (left, high))


class FrontageTest(unittest.TestCase):
    def test_city_rows_have_explainable_placement_and_stable_ids(self):
        extra = ['service', [[0, 55], [60, 55]]]
        occupied = OCCUPIED + [square(80, 10, 90, 18)]
        proposals = suggest_frontage([ROAD, extra], occupied)
        reversed_road = [ROAD[0], list(reversed(ROAD[1])), ROAD[2]]
        self.assertEqual(proposals, suggest_frontage(
            [extra, reversed_road, reversed_road], reversed(occupied),
        ))
        self.assertEqual(proposals, suggest_frontage(
            [{'kind': 'residential', 'pts': ROAD[1], 'id': ROAD[2], 'width': 7}, extra], occupied,
        ))
        self.assertEqual(len({p.id for p in proposals}), len(proposals))
        self.assertIn((50, 13), {(p.x, p.z) for p in proposals})
        first = proposals[0]
        self.assertEqual((first.x, first.z, first.yaw), (10, 13, 0))
        self.assertEqual(first.source, SOURCE)
        self.assertEqual(first.evidence.road_ref, 'osm/42')
        self.assertEqual(first.evidence.station_m, 10)
        self.assertEqual(first.evidence.nearest_occupied_m, 4)
        self.assertGreater(first.confidence, proposals[1].confidence)

    def test_no_greenfield_or_non_residential_frontage(self):
        self.assertEqual(suggest_frontage([ROAD], []), ())
        self.assertEqual(suggest_frontage([ROAD], [square(200, 200, 210, 210)]), ())
        self.assertEqual(suggest_frontage([['primary', ROAD[1]]], OCCUPIED), ())
        self.assertEqual(suggest_frontage([['living_street', [[0, 0], [21, 0]]]], OCCUPIED), ())

    def test_occupied_footprints_and_cross_streets_are_obstacles(self):
        crossing = ['service', [[30, -25], [30, 25]]]
        occupied = OCCUPIED + [square(4, -17, 5, -9)]
        proposals = suggest_frontage([ROAD, crossing], occupied)
        centres = {(p.x, p.z) for p in proposals}
        self.assertIn((10, 13), centres)
        self.assertNotIn((10, -13), centres)
        self.assertFalse(any(x == 30 for x, _ in centres))
        for p in proposals:
            for ring in occupied:
                self.assertGreater(ring_distance(p.footprint, tuple(map(tuple, ring))), 1.6)
            self.assertGreater(ring_segment_distance(p.footprint, *crossing[1]), 4.4)

    def test_bent_road_uses_local_tangent_and_other_proposals_keep_clearance(self):
        bent = ['residential', [[0, 0], [20, 20], [20, 60]], 'osm/43']
        branch = ['residential', [[41, 22], [41, 65]], 'osm/44']
        occupied = [square(0, 25, 3, 30), square(61, 43, 69, 52)]
        proposals = suggest_frontage([bent, branch], occupied)
        self.assertTrue(any(math.isclose(p.yaw, -math.pi / 4, abs_tol=0.001) for p in proposals))
        self.assertTrue(any(math.isclose(abs(p.yaw), math.pi / 2, abs_tol=0.001) for p in proposals))
        for i, p in enumerate(proposals):
            for other in proposals[:i]:
                self.assertGreater(ring_distance(p.footprint, other.footprint), 1.6)

    def test_geometry_handles_concavity_containment_and_crossing(self):
        concave = ((0, 0), (8, 0), (8, 2), (2, 2), (2, 8), (0, 8))
        self.assertEqual(ring_distance(concave, square(3, 3, 5, 5)), 1)
        self.assertEqual(ring_distance(concave, square(0.5, 3, 1.5, 5)), 0)
        self.assertEqual(ring_distance(concave, square(-1, 3, 4, 4)), 0)
        self.assertEqual(ring_distance(concave, square(2, 3, 3, 4)), 0)
        self.assertEqual(ring_segment_distance(concave, (-1, 1), (9, 1)), 0)
        self.assertEqual(ring_segment_distance(concave, (3, 3), (5, 5)), 1)

    def test_review_and_export_only_explicit_acceptance(self):
        proposals = suggest_frontage([ROAD], OCCUPIED)
        accepted, rejected, pending = proposals[:3]
        decisions = {accepted.id: 'accepted', rejected.id: 'rejected'}
        review = review_suggestions(proposals, decisions)
        self.assertEqual([row.status for row in review[:3]], ['accepted', 'rejected', 'pending'])
        output = export_accepted(proposals, decisions, taken_edit_ids=['edit/1'], world_hash='fixture')
        self.assertEqual(output['base'], {'worldHash': 'fixture'})
        self.assertEqual(output['added'], [accepted.added_row('edit/2')])
        self.assertEqual(export_accepted(proposals, {})['added'], [])
        decisions[pending.id] = 'accepted'
        self.assertEqual(export_accepted(proposals, decisions), export_accepted(reversed(proposals), decisions))
        with self.assertRaisesRegex(ValueError, 'unknown suggestion'):
            export_accepted(proposals, {'missing': 'accepted'})
        with self.assertRaisesRegex(ValueError, 'accepted or rejected'):
            export_accepted(proposals, {accepted.id: 'maybe'})
        with self.assertRaisesRegex(ValueError, 'duplicate suggestion'):
            export_accepted([accepted, accepted], {})

    def test_preview_never_accepts_decisions(self):
        data = json.loads(Path(__file__).with_name('example.json').read_text())
        result = preview(data)
        self.assertTrue(result['proposals'])
        self.assertEqual({row['status'] for row in result['proposals']}, {'pending'})
        self.assertEqual(preview(data), result)
        with self.assertRaises(ValueError):
            preview({**data, 'decisions': {}})

    def test_city_generator_imports_exported_pose(self):
        road = ['residential', [[0, 0], [60, 60]], 'osm/99']
        proposals = suggest_frontage([road], OCCUPIED)
        picked = proposals[0]
        payload = json.dumps(export_accepted(proposals, {picked.id: 'accepted'})).encode()
        osm = {'elements': []}
        root = os.environ.get('CITY_ROOT')
        if not root:
            self.skipTest('set CITY_ROOT to a trusted City checkout')
        stage = Path(root) / 'map/generator/stages/05_session_edits.py'
        self.assertTrue(stage.is_file(), str(stage))
        result = runpy.run_path(str(stage), init_globals={
            'math': math, 'hashlib': hashlib, 'json': json,
            'edits': SimpleNamespace(session_bytes=lambda: payload),
            'osm': osm, 'lonlat': lambda x, z: (x, z),
        })
        self.assertEqual(result['added_buildings'], [('edit/1', -3000001)])
        way = osm['elements'][0]
        self.assertEqual(way['tags']['building'], 'house')
        corners = [(p['lon'], p['lat']) for p in way['geometry'][:-1]]
        for loaded, proposed in zip(corners, picked.footprint, strict=True):
            self.assertAlmostEqual(math.dist(loaded, proposed), 0)


if __name__ == '__main__':
    unittest.main()
