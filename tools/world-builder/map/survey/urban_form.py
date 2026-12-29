"""Local context and storey estimates on whole footprints, before clipping into tiles."""
from collections import Counter
from dataclasses import dataclass
import math
from statistics import median

import numpy as np
from scipy.spatial import cKDTree
import shapely as s

# Same class priors as the Sumy builder. They are not observations.
TYPE_HEIGHT = {
    'apartments': 16, 'church': 14, 'cathedral': 14,
    'office': 10, 'hospital': 10, 'school': 10, 'public': 10, 'university': 10, 'college': 10,
    'industrial': 8, 'warehouse': 8, 'commercial': 8, 'retail': 6, 'kindergarten': 6,
    'garage': 3, 'garages': 3, 'shed': 3, 'hut': 3, 'cabin': 3, 'roof': 3,
}
USES = {
    'detached': 'house detached semidetached_house bungalow farmhouse',
    'apartments': 'apartments dormitory',
    'commercial': 'retail supermarket commercial office kiosk',
    'industrial': 'warehouse industrial factory manufacture',
    'civic': 'school kindergarten college hospital clinic university public townhall library',
    'utility': 'garages garage shed roof barn hut cabin outbuilding farm_auxiliary',
    'religious': 'church chapel cathedral place_of_worship',
}
FAMILY = {tag: group for group, tags in USES.items() for tag in tags.split()}
LOCAL_M = 160


def positive(value):
    try:
        n = float(value.strip().removesuffix('m').replace(',', '.'))
    except (ValueError, AttributeError):
        return None
    return n if 0 < n < 300 else None


def use_tag(tags):
    kind = tags.get('building', 'yes')
    if kind in ('yes', 'building'):
        if tags.get('amenity') in FAMILY:
            return tags['amenity']
        if tags.get('shop') not in (None, 'no', 'vacant'):
            return 'retail'
    return kind


@dataclass(frozen=True)
class Building:
    key: str
    shape: object
    tags: dict


class Neighbourhood:
    def __init__(self, buildings, centres=()):
        self.items = sorted(buildings, key=lambda b: b.key)
        if not self.items or len({b.key for b in self.items}) != len(self.items):
            raise ValueError('Expected non-empty footprints with unique identities')
        shapes = [b.shape for b in self.items]
        self.xy = s.get_coordinates(s.centroid(shapes))
        self.area = s.area(shapes)
        if not np.all(np.isfinite(self.area) & (self.area > 0)):
            raise ValueError('Invalid building area')
        # Long dimension is independent of compass direction and vertex order.
        rectangles = s.minimum_rotated_rectangle(shapes)
        edges = np.diff(s.get_coordinates(rectangles).reshape(-1, 5, 2), axis=1)
        self.length = np.linalg.norm(edges, axis=2).max(axis=1)
        self.tree = cKDTree(self.xy)
        self.centres = cKDTree(centres) if len(centres) else None
        self.types = [use_tag(b.tags) for b in self.items]
        self.families = [FAMILY.get(t, 'unknown' if t in ('yes', 'residential', 'building') else 'other')
                         for t in self.types]
        self.levels = [positive(b.tags.get('building:levels')) for b in self.items]
        self.heights = [positive(b.tags.get('height')) for b in self.items]
        self.donors = [i for i, n in enumerate(self.levels) if n and n.is_integer() and n <= 60]
        self.known = cKDTree(self.xy[self.donors])

    def centre_distance(self, point):
        return round(float(self.centres.query(point)[0]), 1) if self.centres else None

    def district(self, point):
        ids = self.tree.query_ball_point(point, LOCAL_M)
        votes = Counter()
        for i in ids:
            group = self.families[i]
            if group not in ('unknown', 'other', 'utility'):
                # A block of flats outweighs a kiosk, but a single warehouse is not a district.
                votes[group] += min(600, round(self.area[i]))
        if len(ids) < 4:
            return 'sparse'
        if votes.total() == 0:
            return 'mixed'
        group = max(sorted(votes), key=votes.get)
        if votes[group] <= 0.5 * votes.total():
            return 'mixed'
        return group

    def family(self, i, district):
        group = self.families[i]
        if group != 'unknown':
            return group, 'tag'
        area, length = self.area[i], self.length[i]
        if district == 'detached' and 50 <= area <= 210 and length <= 25:
            return 'detached', 'context'
        if district == 'apartments' and area >= 300 and 9 <= area / length <= 24 and length >= 24:
            return 'apartments', 'context'
        if district == 'industrial' and area >= 450:
            return 'industrial', 'context'
        return 'unknown', 'unknown'

    def estimate(self, i, group, hidden=None):
        """Only measured neighbours can vote. Hide a spatial block during evaluation."""
        if hidden is None:
            if self.heights[i]:
                return self.heights[i], 'height', []
            if self.levels[i]:
                return self.levels[i] * 3 + 1, 'levels', []
        if group in ('detached', 'apartments', 'unknown'):
            matches = []
            x, z = self.xy[i]
            for index in self.known.query_ball_point(self.xy[i], 450):
                j = self.donors[index]
                if j == i or (hidden is not None and self.block(j) == hidden):
                    continue
                if self.families[j] != group:
                    continue
                ratio = self.area[j] / self.area[i]
                length = self.length[j] / self.length[i]
                if not (0.55 <= ratio <= 1.8 and 0.7 <= length <= 1.43):
                    continue
                distance = math.hypot(x - self.xy[j, 0], z - self.xy[j, 1])
                score = distance + 220 * (abs(math.log(ratio)) + abs(math.log(length)))
                matches.append((score, j))
            peers = [j for _, j in sorted(matches)[:7]]
            if len(peers) >= 3:
                floors = math.floor(median(self.levels[j] for j in peers) + 0.5)
                agree = [j for j in peers if abs(self.levels[j] - floors) <= 1]
                if len(agree) >= max(3, math.ceil(len(peers) * 0.7)):
                    return 3 * floors + 1, 'neighbours', [self.items[j].key for j in peers]
        if self.types[i] in ('retail', 'kiosk') and self.area[i] <= 40:
            return 4, 'small_shop', []
        if self.types[i] in TYPE_HEIGHT:
            return TYPE_HEIGHT[self.types[i]], 'type', []
        if group in ('apartments', 'industrial'):
            return (16 if group == 'apartments' else 8), 'context', []
        return 4, 'fallback', []

    def block(self, i):
        x, z = self.xy[i]
        return math.floor(x / 200), math.floor(z / 200)
