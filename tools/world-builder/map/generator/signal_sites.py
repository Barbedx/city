"""Find a roadside mount on the right of an incoming lane, facing its drivers."""
from shapely.geometry import Point

CLEAR_M = 0.65  # Radius around the pole, including the head and a kerb margin.
SETBACK_M = 3.0
VERGE_M = 1.15
STEP_M = 0.5
MAX_SETBACK_M = 24
EXTRA_VERGE_M = 4


def roadside(point, tx, tz, width, roads, buildings, water):
    # Pull back along the approach past the cross street first. Widen the offset
    # only if the mapped centreline bends or the actual carriageway is wider.
    for i in range(int(EXTRA_VERGE_M / STEP_M) + 1):
        side = width / 2 + VERGE_M + i * STEP_M
        for j in range(int((MAX_SETBACK_M - SETBACK_M) / STEP_M) + 1):
            back = SETBACK_M + j * STEP_M
            x = point[0] - tx * back - tz * side
            z = point[1] - tz * back + tx * side
            foot = Point(x, z)
            if roads.query(foot, predicate='dwithin', distance=CLEAR_M).size:
                continue
            if buildings is not None and buildings.intersects(foot):
                continue
            if not water.intersects(foot):
                return x, z
    raise ValueError(f'No clear roadside signal site near {point} for approach {(tx, tz)}')
