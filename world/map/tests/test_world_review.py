import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'generator'))
import edits
import world_review as review


class ReviewTest(unittest.TestCase):
    def setUp(self):
        self.policy = json.loads(review.PILOT.read_text())
        self.before = edits.read(ROOT / 'review/before.edits')
        self.after = edits.read(ROOT / 'review/after.edits')

    def report(self):
        return review.propose(self.before, self.after, self.policy)

    def authorize(self, actor, **votes):
        return review.authorize(self.before, self.after, self.policy, actor, votes)

    def test_crossing(self):
        report = self.report()
        self.assertEqual(report['zones'], ['east', 'west'])
        svg = ElementTree.fromstring(review.svg(report, self.policy))
        self.assertEqual(len(svg.findall('{*}polyline')), 2)
        votes = dict.fromkeys(['west-owner', 'east-owner'], report['revision'])
        with self.assertRaises(PermissionError):
            self.authorize('west-editor', **votes)
        with self.assertRaises(PermissionError):
            self.authorize('roads-team', **{'west-owner': report['revision']})
        self.assertEqual(self.authorize('roads-team', **votes), report)
        self.after['roads'][0]['pts'][1][1] += 1
        with self.assertRaises(PermissionError):
            self.authorize('roads-team', **votes)

    def test_single_district_and_self_review(self):
        self.before['roads'] = []
        self.after['roads'][0]['pts'] = [[650, 900], [750, 900]]
        self.policy['west']['reviewers'].append('west-editor')
        rev = self.report()['revision']
        with self.assertRaises(PermissionError):
            self.authorize('west-editor', **{'west-editor': rev})
        self.assertEqual(self.authorize('west-editor', **{'west-owner': rev})['zones'], ['west'])
        self.after['roads'][0]['pts'][1][0] = 785
        self.assertEqual(self.report()['zones'], ['east', 'west'])

    def test_move_and_delete(self):
        self.before['roads'][0]['pts'] = [[650, 900], [750, 900]]
        self.after['roads'][0]['pts'] = [[850, 900], [950, 900]]
        self.assertEqual(self.report()['zones'], ['east', 'west'])
        del self.after['roads']
        self.after['version'] = 1
        self.assertEqual(self.report()['zones'], ['west'])

    def test_invalid(self):
        original = self.after
        for pts in ([[650, 900], [950, 900]], [[650, 900], [800, 900]],
                    [[610, 900], [650, 900]], [[650, 900], [650.5, 900]],
                    [[650, True], [700, 900]], [[650, 900], [float('nan'), 900]]):
            self.after = copy.deepcopy(original)
            self.after['roads'][0]['pts'] = pts
            with self.assertRaises(ValueError):
                self.report()
        for extra in ({'trees': [{'id': 't/1'}]}, {'roads': original['roads'] * 2},
                      {'base': {'worldHash': 'stale'}}, {'actor': 'roads-team'},
                      {'roads': [{'id': 'osm/1', 'remove': True}]}):
            self.after = {**original, **extra}
            with self.assertRaises(ValueError):
                self.report()

    def test_city_import(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'pilot.json').write_text(json.dumps(self.before))
            result = edits.add(ROOT / 'review/after.edits', 'road', ROOT / 'review/before.edits', root)
            self.assertEqual(result['changed'], 1)
            self.assertEqual(edits.merge(edits.session_files(root))['roads'], self.after['roads'])


if __name__ == '__main__':
    unittest.main()
