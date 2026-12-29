"""Street-facing wall and conservative space probes, in the horizontal X,Z plane.

A strip is evidence of room, not a plot of land or permission to place furniture.
"""
import math

import numpy as np
import shapely as s

FRONT_REACH = 65.0
YARD_REACH = 25.0
SIDEWALK = 1.8
TREE_STRIP = 2.0
PARKING = 2.4


def point(xy):
    return [round(float(c), 3) for c in xy]


def main_polygon(shape):
    """Choose the largest component consistently for entrances and yard depth."""
    shape = shape.normalize()
    if shape.geom_type == 'MultiPolygon':
        shape = max(shape.geoms, key=lambda p: p.area)
    return shape if shape.geom_type == 'Polygon' else None


class StreetSpace:
    def __init__(self, buildings, roads, barriers):
        self.roads = sorted(roads, key=lambda r: r[0])
        surfaces = [shape for _, _, shape in self.roads]
        self.streets = s.STRtree(surfaces)
        self.buildings = s.STRtree([b.shape for b in buildings])
        self.blocked = s.STRtree([*self.buildings.geometries, *surfaces, *barriers])

    def depth(self, origin, direction, length, width, obstacles=None):
        """Stop at the first obstacle anywhere across the strip, not just its centre."""
        across = np.array([-direction[1], direction[0]]) * width / 2
        edge = np.array([origin - across, origin + across])
        strip = s.Polygon([*edge, *(edge[::-1] + direction * length)])
        tree = self.blocked if obstacles is None else obstacles
        ids = tree.query(strip, predicate='intersects')
        if len(ids):
            hits = s.intersection(tree.geometries[ids], strip)
            length = min(length, float(((s.get_coordinates(hits) - origin) @ direction).min()))
        return math.floor(max(0, length) * 100) / 100

    def analyse(self, i):
        shape = main_polygon(self.buildings.geometries[i])
        if shape is None:
            return None
        # CCW exterior: the right normal points out. Ignore holes and tiny bevels.
        ring = np.asarray(s.orient_polygons(shape).exterior.coords)
        edges = np.diff(ring, axis=0)
        lengths = np.linalg.norm(edges, axis=1)
        use = lengths >= 2
        if not use.any():
            return None
        starts = ring[:-1][use]
        edges, lengths = edges[use], lengths[use]
        middle = starts + edges / 2
        normals = np.column_stack((edges[:, 1], -edges[:, 0])) / lengths[:, None]
        rays = s.linestrings(np.stack((middle, middle + normals * FRONT_REACH), axis=1))
        walls, streets = self.streets.query(rays, predicate='intersects')
        if not len(walls):
            return None
        sections = s.intersection(rays[walls], self.streets.geometries[streets])
        gaps = s.distance(s.points(middle[walls]), sections)
        options = []
        for wall, road, gap in zip(walls, streets, gaps):
            key, kind, _ = self.roads[road]
            # Prefer a broad wall on a street to the end wall on a service drive.
            score = gap + (10 if kind == 'service' else 0) - 0.3 * min(25, lengths[wall])
            options.append((score, key, wall, road, gap))
        for _, key, wall, road, gap in sorted(options):
            if gap < 0.05:
                continue
            origin, normal = middle[wall], normals[wall]
            curb = origin + normal * gap
            sight = s.LineString([origin + normal * 0.01, curb - normal * 0.01])
            if len(self.buildings.query(sight, predicate='intersects')):
                continue
            if len(self.streets.query(sight, predicate='intersects')):
                continue
            width = min(6.0, float(lengths[wall]))
            # A skew road can cut the corners of the strip well before its centre.
            safe = self.depth(origin, normal, gap, width, self.streets) - 0.02
            free = self.depth(origin + normal * safe, -normal, safe, width) if safe > 0 else 0
            # Reverse the same ray through the entire footprint, including concave wings.
            span = math.hypot(*np.subtract(shape.bounds[2:], shape.bounds[:2])) + 1
            through = s.LineString([origin, origin - normal * span])
            cuts = s.get_coordinates(shape.intersection(through))
            if not len(cuts):
                continue
            distance = ((origin - cuts) @ normal).max()
            rear = origin - normal * (distance + 0.01)
            yard = self.depth(rear, -normal, YARD_REACH, 2.0)
            return {
                'way': int(key), 'wall': [point(starts[wall]), point(starts[wall] + edges[wall])],
                'curb': point(curb), 'setbackM': round(float(gap), 2),
                'stripStart': point(origin + normal * max(0, safe)),
                'widthM': round(width, 2), 'clearM': free,
                'sidewalk': free >= SIDEWALK,
                'sidewalkAndTrees': free >= SIDEWALK + TREE_STRIP,
                'sidewalkAndParking': width >= 6 and free >= SIDEWALK + PARKING,
                'yardOrigin': point(rear), 'yardDepthM': yard,
            }
        return None
