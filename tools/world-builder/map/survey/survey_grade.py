"""Check the full footprint before splitting it between survey tiles."""
import math

import numpy as np
import shapely as s

MIN_EXPOSED_M = 2.4
WALL_STEP_M = 2.0


def roof_height(outline, height, sample, step):
    """Keep the surveyed roof unless the triangulated grid would bury a wall.

    Sample the same diagonal as build_tile, in world coordinates. The two halves
    of a house straddling a tile edge must agree even on a steep hillside.
    """
    points = s.get_coordinates(s.segmentize(outline.boundary, WALL_STEP_M))
    grid = np.floor(points / step) * step
    u, v = ((points - grid) / step).T
    corners = grid[:, None, :] + step * np.array([[0, 0], [1, 0], [0, 1], [1, 1]])
    h00, h10, h01, h11 = sample(*corners.reshape(-1, 2).T).reshape(-1, 4).T
    grade = (np.maximum(1 - u - v, 0) * h00 + np.minimum(u, 1 - v) * h10
             + np.minimum(v, 1 - u) * h01 + np.maximum(u + v - 1, 0) * h11)
    top = float(sample(*s.get_coordinates(outline).T).max()) + height
    if not math.isfinite(top) or not np.isfinite(grade).all():
        raise ValueError(f'Missing building grade near {points[0]}')
    return max(top, float(grade.max()) + MIN_EXPOSED_M)
