"""Railway surfaces in metres, relative to the rendered terrain triangles."""
import math

import region_surface

BALLAST_M = 0.12
SLEEPER_M = 0.21
HEAD_M = 0.30
STEP_M = 5.0


def sleeper(x, z, ux, uz, ground):
    """A 2.6 m tie across the two rails, not along the track."""
    def corner(along, across):
        px = x + ux * along - uz * across
        pz = z + uz * along + ux * across
        return px, ground(px, pz) + SLEEPER_M, pz

    return [corner(a, b) for a, b in ((-0.12, -1.3), (-0.12, 1.3), (0.12, 1.3), (0.12, -1.3))]


def check_ballast(triangles, ground, max_edge):
    """Check the interior too: even perfect vertices can span a hollow or cut a hill."""
    def check(x, y, z):
        error = y - ground(x, z) - BALLAST_M
        if not math.isfinite(error) or abs(error) > 0.001:
            raise ValueError(f'rail ballast at {x:.2f},{z:.2f}: height error {error:.3f} m')

    for tri in triangles:
        for i, (x, y, z) in enumerate(tri):
            a, b, c = tri[i - 1]
            if math.hypot(x - a, z - c) > max_edge + 1e-6:
                raise ValueError(f'rail ballast at {x:.2f},{z:.2f}: edge exceeds {max_edge:.2f} m')
            check(x, y, z)
            check((x + a) / 2, (y + b) / 2, (z + c) / 2)
        check(*(sum(axis) / 3 for axis in zip(*tri)))


def drape_region(bed, positions, indices):
    for tri, ground, max_edge in region_surface.drape_region(bed, positions, indices, BALLAST_M):
        check_ballast([tri], ground, max_edge)
        yield tri
