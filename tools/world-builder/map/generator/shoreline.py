"""Use the bank of the entire connected water surface, not an internal river seam."""
import shapely
from shapely.geometry import Point

TREE_REACH_M = 1.0
SHRUB_REACH_M = 5.0


def too_far(water, x, z, reach=SHRUB_REACH_M):
    return (shapely.contains_xy(water, x, z) and
            water.boundary.distance(Point(x, z)) > reach)


def submerged_trees(rows, water):
    """All trees.json species become trees, even small instances after canopy fitting."""
    hit = [False] * len(rows)
    if rows and not water.is_empty:
        shapely.prepare(water)
        points = shapely.points([(row[0], row[2]) for row in rows])
        inside = shapely.contains(water, points).nonzero()[0]
        distances = shapely.distance(water.boundary, points[inside])
        for i in inside[distances > TREE_REACH_M]:
            hit[i] = True
    return hit
