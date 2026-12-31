"""The free strip between a gate and the street. Pure."""
import shapely
from shapely import STRtree
from shapely.geometry import Point, Polygon

SIDE_M = 0.45            # beside the gate
DEEPEST_M = 14.0         # a gate farther from the asphalt has a drive of its own
STEPS_M = (1.5, -1.5, 3.0, -3.0, 4.5, -4.5, 6.0, -6.0)


class GateWays:
    def __init__(self, fronts, axis_distance):
        """fronts: gated fronts of 28_plots.py; axis_distance(x, z): metres to the axis of the street."""
        self.shapes = []
        for front in fronts:
            (ax, az), (bx, bz) = front['gate_a'], front['gate_b']
            nx, nz = front['out']
            reach = min(DEEPEST_M, axis_distance(*front['gate_mid']))
            if reach <= 0:
                continue
            strip = Polygon([(ax, az), (bx, bz), (bx + nx * reach, bz + nz * reach), (ax + nx * reach, az + nz * reach)])
            self.shapes.append(strip.buffer(SIDE_M))
        self.tree = STRtree(self.shapes)

    def taken(self, x, z, radius=0.0):
        """A thing of this radius would stand in the way of a gate."""
        at = Point(x, z)
        return len(self.tree.query(at.buffer(radius) if radius else at, predicate='intersects')) > 0

    def step_aside(self, x, z, tx, tz, free):
        """(x, z) or the nearest free place along the street (tx, tz) off every gate; None: there is none."""
        if not self.taken(x, z):
            return x, z
        for step in STEPS_M:
            px, pz = x + tx * step, z + tz * step
            if not self.taken(px, pz) and free(px, pz):
                return px, pz
        return None

    def mask(self, points):
        """[(x, z)] → one bool each."""
        hit = [False] * len(points)
        if points and self.shapes:
            for index in self.tree.query(shapely.points(points), predicate='intersects')[0]:
                hit[int(index)] = True
        return hit
