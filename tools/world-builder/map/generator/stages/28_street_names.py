street_on_fence = 0
street_on_building = 0
street_skipped = 0
plate_fences = STRtree([LineString(side) for side in fence_segments])
PLATE_REACH_M = 30.0
PLATE_PROUD_M = 0.07     # in front of the boards


def plate_fence(job):
    """The nearest point of a fence that runs along the street of the plate and stands behind it."""
    at, best = Point(job['x'], job['z']), None
    for i in plate_fences.query(at, predicate='dwithin', distance=PLATE_REACH_M):
        side = LineString(fence_segments[int(i)])
        (ax, az), (bx, bz) = side.coords
        if abs((bx - ax) * job['nx'] + (bz - az) * job['nz']) > 0.35 * side.length:
            continue
        spot = side.interpolate(side.project(at))
        # Towards the street the fence must not be across it.
        if (spot.x - at.x) * job['nx'] + (spot.y - at.y) * job['nz'] > 1.5:
            continue
        found = (side.distance(at), int(i), spot.x, spot.y)
        best = min(best, found) if best else found
    return best


def plate_wall(job):
    """(distance, x, z) of the nearest wall that faces the street of the plate, or None."""
    wall = None
    for poly in building_polys:
        if poly.area < 15.0:
            continue
        minx, minz, maxx, maxz = poly.bounds
        if job['x'] < minx - 30 or job['x'] > maxx + 30 or job['z'] < minz - 30 or job['z'] > maxz + 30:
            continue
        coords = list(poly.exterior.coords)[:-1]
        for index, a in enumerate(coords):
            b = coords[(index + 1) % len(coords)]
            ax, az = a
            bx, bz = b
            ex, ez = bx - ax, bz - az
            length2 = ex * ex + ez * ez
            if length2 < 1e-6:
                continue
            if abs(ex * job['nx'] + ez * job['nz']) > 0.5 * math.sqrt(length2):
                continue   # an end wall: the plate would hang edge-on to the street
            t = max(0.0, min(1.0, ((job['x'] - ax) * ex + (job['z'] - az) * ez) / length2))
            px, pz = ax + ex * t, az + ez * t
            distance = math.hypot(job['x'] - px, job['z'] - pz)
            if (px - job['x']) * job['nx'] + (pz - job['z']) * job['nz'] > 1.5:
                continue
            if wall is None or distance < wall[0]:
                wall = (distance, px, pz)
    return wall if wall is not None and wall[0] < 45.0 else None


for corners in street_jobs:
    _hung = [(plate_fence(corner), corner) for corner in corners]
    fence, job = min(((found, corner) for found, corner in _hung if found is not None),
                     key=lambda item: item[0][0], default=(None, corners[0]))
    if fence is not None:
        _, _, px, pz = fence
        fence_base = terrain_at(px, pz, heights, cell_x, cell_z)
        add_street_quad(px + job['nx'] * PLATE_PROUD_M, pz + job['nz'] * PLATE_PROUD_M,
                        job['nx'], job['nz'], job['name'], fence_base + 1.45)
        street_on_fence += 1
        continue
    # No plot fence at any corner: the nearest wall that faces the street.
    wall, job = min(((plate_wall(corner), corner) for corner in corners),
                    key=lambda item: item[0][0] if item[0] else math.inf)
    if wall is not None:
        _, px, pz = wall
        nx, nz = job['nx'], job['nz']
        wall_base = terrain_at(px, pz, heights, cell_x, cell_z)
        add_street_quad(px + nx * 0.06, pz + nz * 0.06, nx, nz, job['name'], wall_base + 2.35)
        street_on_building += 1
        continue
    # Neither a fence nor a wall looks at the street here: no plate, rather than a scrap of fence on the verge.
    street_skipped += 1
print('street sign mounts: fence', street_on_fence, 'building', street_on_building, 'without a place', street_skipped, flush=True)
print('front fences', fenced_plots, 'incl.', len(detailed_plots), 'detailed plots;', len(private_plots), 'private plots total', flush=True)
