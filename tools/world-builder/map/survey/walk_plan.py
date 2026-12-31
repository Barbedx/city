"""Tag the two sides of built-up streets. The packed deck, not OSM, defines their edges."""
import numpy as np
import osmium
import shapely as s

from navigation import LOCAL, MAJOR, project
from urban_form import positive
from urban_inputs import WIDTH
from street_plan import SOFT, Plan
from urban_plan import plan_rows

PAVED, LAWN, GRAVEL = 1, 2, 3
STREETS = (LOCAL | MAJOR) - {'motorway', 'trunk', 'service'}


def profile(tags, side, road=None):
    """Side is relative to the original OSM direction (City +Z is south). `road` (street_plan.py) decides
    where nothing is mapped: an earth lane has no profile at all, a street of private houses a gravel verge."""
    general = tags.get('sidewalk:both', tags.get('sidewalk'))
    value = tags.get('sidewalk:' + side, general)
    if value in ('no', 'none') or (value in ('left', 'right') and value != side):
        return GRAVEL
    if value == 'separate':
        return LAWN
    if value in ('yes', 'both', side):
        return PAVED
    if road and road['soft'] and road['class'] == 'lane':
        return 0
    if road and (road['private'] or road['class'] == 'lane'):
        return GRAVEL
    return GRAVEL if tags.get('surface') in SOFT or tags.get('highway') == 'living_street' else PAVED


class Streets:
    def __init__(self, axes, fronts, crossings=(), protected=()):
        self.axes = s.STRtree([axis for axis, *_ in axes])
        self.rules = np.array([row[1:] for row in axes])
        self.fronts = s.STRtree(s.points(fronts) if len(fronts) else [])
        self.crossings = s.STRtree(crossings)
        self.protected = s.STRtree(protected)

    @classmethod
    def load(cls, target, path, package):
        fronts = [r['front']['curb'] for r in plan_rows(target, path)
                  if r['front'] and r['use'] not in ('utility', 'industrial') and r['areaM2'] >= 35]
        axes, crossings, protected = [], [], []
        roads = Plan.load(target, path, package).by_id
        for obj in osmium.FileProcessor(str(path)).with_locations():
            tags = obj.tags
            kind = tags.get('highway')
            if obj.is_node() and obj.location.valid():
                if kind == 'crossing' or tags.get('kerb') in ('lowered', 'flush'):
                    crossings.append(s.Point(project(obj.location)))
                elif kind == 'street_lamp':
                    protected.append(s.Point(project(obj.location)).buffer(0.25))
                continue
            if not obj.is_way() or len(obj.nodes) < 2 or tags.get('tunnel', 'no') != 'no':
                continue
            rail = tags.get('railway') in ('rail', 'light_rail', 'tram')
            if not (kind in STREETS or rail) or not all(n.location.valid() for n in obj.nodes):
                continue
            line = s.LineString([project(n.location) for n in obj.nodes])
            if rail:
                protected.append(line.buffer(3))
            elif line.length and tags.get('bridge', 'no') == 'no' and tags.get('area') != 'yes':
                radius = (positive(tags.get('width')) or WIDTH.get(kind, 4)) / 2
                axes.append((line, radius, *(profile(tags, side, roads.get(obj.id)) for side in ('left', 'right'))))
        return cls(axes, fronts, crossings, protected)

    def classify(self, mid, normal):
        """A matching centreline must be one road radius inwards, not a crossing side road."""
        kind = np.zeros(len(mid), dtype=int)
        if not len(self.axes.geometries):
            return kind
        points = s.points(mid)
        near = np.unique(self.fronts.query(points, predicate='dwithin', distance=45)[0])
        if not len(near):
            return kind
        rows, ways = self.axes.query_nearest(points[near], max_distance=13, all_matches=False)
        idx = near[rows]
        lines = self.axes.geometries[ways]
        radius, left, right = self.rules[ways].T
        at = s.line_locate_point(lines, points[idx])
        def sample(delta):
            return s.get_coordinates(s.line_interpolate_point(lines, np.maximum(0, at + delta)))
        delta = mid[idx] - sample(0)
        tangent = sample(0.15) - sample(-0.15)
        good = (np.abs(np.linalg.norm(delta, axis=1) - radius) < 0.09) & (
            (delta * normal[idx]).sum(axis=1) > 0.98 * radius)
        side = tangent[:, 0] * delta[:, 1] - tangent[:, 1] * delta[:, 0]
        kind[idx[good]] = np.where(side < 0, left, right)[good]
        return kind


def edges(road):
    """Outward-facing pairs and normals. Retain bends and split for narrow access cuts."""
    rings = s.get_rings(s.get_parts(s.orient_polygons(road.normalize())))
    coords, ring = s.get_coordinates(rings, return_index=True)
    a, b = coords[:-1], coords[1:]
    length = np.linalg.norm(b-a, axis=1)
    ids = np.flatnonzero((ring[:-1] == ring[1:]) & (length >= 0.25))
    # Split only the long straights; keep common endpoints identical across samples.
    count = np.ceil(length[ids] / 1.5).astype(int)
    index = np.repeat(ids, count)
    n = np.repeat(count, count)
    start = np.arange(len(n)) - np.repeat(np.cumsum(count) - count, count)
    v = (b-a)[index]
    frac = (start[:, None] + [0, 1]) / n[:, None]
    xy = a[index, None] + frac[:, :, None] * v[:, None]
    normal = v[:, [1, 0]] * [1, -1] / length[index, None]
    return xy, normal, index, start // 6
