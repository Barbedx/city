"""What kind of street every mapped road of a survey is, with the rules Okhtyrka uses. No meshes here."""
from collections import Counter, defaultdict
from functools import lru_cache
import json
import math
from pathlib import Path

import osmium
import shapely as s

from art_rules import houses  # noqa: F401  (puts the generator of Okhtyrka on the path)
from art_surface import TILE
from navigation import project
from urban_form import positive
from urban_inputs import WIDTH, read_pbf
from urban_plan import plan_rows
import priority_signs
import street_class

SOFT = {'ground', 'unpaved', 'gravel', 'fine_gravel', 'compacted', 'sand', 'dirt', 'earth', 'grass', 'mud'}
PRIVATE_SHARE = 0.7        # from this share of detached houses on, a street has no slabs
TOWNS = {'city': 1, 'town': 3, 'village': 8, 'hamlet': 14}   # a city reaches farther than a village
SCHOOLS = ('school', 'kindergarten')


class Plan:
    """`roads`: dicts of `street_class` and `priority_signs`, with `soft` and `private` added."""

    def __init__(self, roads, crossings=(), schools=()):
        self.roads = roads
        self.by_id = {road['id']: road for road in roads}
        self.crossings, self.schools = list(crossings), list(schools)
        self.lines = [s.LineString(road['pts']) for road in roads]
        self.tree = s.STRtree(self.lines)

    @classmethod
    @lru_cache(maxsize=1)
    def load(cls, target, path, package):
        """The roads of the package `package`; the extract around it has many more."""
        tiles = set(json.loads((Path(package) / 'index.json').read_text())['tiles'])
        fronts = defaultdict(Counter)
        for row in plan_rows(target, path):
            if row['front'] and row['areaM2'] >= 30 and row['use'] != 'utility':
                fronts[row['front']['way']][row['use'] == 'detached'] += 1
        roads, crossings, schools, places = [], [], [], []
        wanted = osmium.filter.KeyFilter('highway', 'amenity', 'place')
        for obj in osmium.FileProcessor(str(path)).with_locations().with_filter(wanted):
            tags = obj.tags
            if tags.get('amenity') in SCHOOLS and (obj.is_node() or obj.is_way()):
                nodes = [obj] if obj.is_node() else list(obj.nodes)
                at = [project(n.location) for n in nodes if n.location.valid()]
                if at:
                    schools.append((sum(p[0] for p in at) / len(at), sum(p[1] for p in at) / len(at)))
            if obj.is_node():
                if tags.get('place') in TOWNS and tags.get('name') and obj.location.valid():
                    places.append((s.Point(project(obj.location)), TOWNS[tags['place']], tags['name']))
                if tags.get('highway') == 'crossing' and obj.location.valid():
                    crossings.append(project(obj.location))
                continue
            kind = tags.get('highway', '').removesuffix('_link')
            if not obj.is_way() or kind not in street_class.DRIVEN or tags.get('area') == 'yes':
                continue
            if tags.get('tunnel', 'no') != 'no' or not all(n.location.valid() for n in obj.nodes):
                continue
            pts = [project(n.location) for n in obj.nodes]
            pts = [p for i, p in enumerate(pts) if not i or p != pts[i - 1]]
            if len(pts) < 2 or not any(f'{math.floor(x / TILE)}_{math.floor(z / TILE)}' in tiles for x, z in pts):
                continue
            roads.append({'id': obj.id, 'kind': kind, 'name': tags.get('name') or '', 'pts': pts,
                          # A slip road is as narrow as the package draws it: by its own tag, `*_link`.
                          'drawWidth': positive(tags.get('width')) or WIDTH.get(tags.get('highway'), 4),
                          'surfaceTag': tags.get('surface'), 'bridge': tags.get('bridge', 'no') != 'no',
                          'oneway': tags.get('oneway') == 'yes' or tags.get('junction') == 'roundabout'})
        found = street_class.classify(roads, [b.shape for b in read_pbf(path)[0]])
        for road in roads:
            middle = s.Point(road['pts'][len(road['pts']) // 2])
            road['place'] = min(places, key=lambda p: p[0].distance(middle) * p[1], default=(0, 0, ''))[2]
            seen = fronts[road['id']]
            road['class'] = found[road['id']]['class']
            road['private'] = road['class'] != 'main' and (
                seen[True] >= PRIVATE_SHARE * seen.total() if seen else road['class'] == 'lane' and bool(road['name']))
            tag = road['surfaceTag']
            road['soft'] = tag in SOFT or (tag is None and road['class'] == 'lane' and road['private'])
            road['built'] = road['class'] != 'lane' and seen.total() >= 2
            road['surface'] = 'road_dirt' if road['soft'] else 'road_minor'
        return cls(roads, crossings, schools)

    def near(self, x, z, reach):
        """[(metres to the axis, road)], nearest first."""
        at = s.Point(x, z)
        hits = self.tree.query(at, predicate='dwithin', distance=reach)
        return sorted(((self.lines[i].distance(at), self.roads[i]) for i in hits), key=lambda row: row[0])

    def zebras(self):
        """[((x, z), road)]: mapped crossings that lie on a road with asphalt."""
        found = []
        for x, z in self.crossings:
            near = [road for far, road in self.near(x, z, 2.0) if not road['soft']]
            if near and all((x - px) ** 2 + (z - pz) ** 2 > 64 for (px, pz), _ in found):
                found.append(((x, z), near[0]))
        return found

    def signs(self):
        return priority_signs.plan(self.roads)
