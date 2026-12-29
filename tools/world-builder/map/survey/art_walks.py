"""Drape street cross sections on quantized asphalt and adjacent terrain, in tile metres."""
from collections import Counter
import struct

import numpy as np
import shapely as s
from shapely.affinity import translate

from art_surface import SCALE, TILE, Surface, plan
from walk_plan import GRAVEL, LAWN, PAVED, edges

# Width includes the kerb and the sloping grass lip back to terrain.
WIDTH = {PAVED: 2.35, LAWN: 0.85, GRAVEL: 1.05}
NARROW = 1.70
MIN_PAVED_M = 1.65  # kerb + 1.2 m walk + grass lip after quantization
RISE_CM = 10
FIELDS = 16


def heights(surface, xy):
    """Barycentric interpolation over all overlapping packed triangles."""
    result = np.full(len(xy), -np.inf)
    p, t = surface.tree.query(s.points(xy), predicate='intersects')
    a, b, c = surface.faces[t].transpose(1, 0, 2)
    u, v = b - a, c - a
    dx, dz = (xy[p] - a[:, [0, 2]]).T
    det = u[:, 0] * v[:, 2] - u[:, 2] * v[:, 0]
    j = (dx * v[:, 2] - dz * v[:, 0]) / det
    k = (u[:, 0] * dz - u[:, 2] * dx) / det
    np.maximum.at(result, p, a[:, 1] + j * u[:, 1] + k * v[:, 1])
    return result


def hits(index, shapes, gap=0):
    blocked = np.zeros(len(shapes), dtype=bool)
    blocked[index.query(shapes, predicate='dwithin', distance=gap)[0]] = True
    return blocked


def obstacles(layers, origin, streets, trees, yards):
    fixed = [plan(layers[k]) for k in ('bridge', 'house', 'water', 'channel')]
    if len(trees):
        fixed.append(s.buffer(s.points(trees[:, [0, 2]]), np.where(trees[:, 3] < 2, 0.75, 0.32)))
    ox, oz = origin
    nearby = streets.protected.query(s.box(ox, oz, ox + TILE, oz + TILE))
    if len(nearby):
        fixed.append([translate(streets.protected.geometries[i], -ox, -oz) for i in nearby])
    drives = []
    for kind, rows in yard_groups(yards):
        if kind == 35:
            fixed.append(s.linestrings(rows[:, [0, 2, 3, 5]].reshape(-1, 2, 2) / 50))
        else:
            drives = plan((rows / SCALE).reshape(-1, 3, 3))
    return s.STRtree(np.concatenate(fixed)), s.STRtree(drives)


def yard_groups(yards):
    offset = 0
    while offset < len(yards):
        kind, n = struct.unpack_from('<II', yards, offset)
        fields = {35: 8, 36: 3}[kind]
        rows = np.frombuffer(yards, '<u2', n*fields, offset + 8).reshape(n, fields)
        yield kind, rows
        offset += 8 + n * fields * 2


def check_profiles(data, yards, key):
    """Check the final encoded cross sections against the matching (possibly cached) aprons."""
    kind, n = struct.unpack_from('<II', data)
    if kind != 37 or len(data) != 8 + n * FIELDS * 2:
        raise ValueError(f'Bad street profile group in {key}')
    rows = np.frombuffer(data, '<u2', offset=8).reshape(-1, 2, 8) / [*SCALE, *SCALE, 1, 1]
    inner, outer = rows[:, :, [0, 2]], rows[:, :, [3, 5]]
    widths = np.linalg.norm(inner - outer, axis=2)
    rise, style = rows[:, :, 6], rows[:, :, 7]
    minimum = np.where(style == PAVED, MIN_PAVED_M, 0.8)
    if (np.any((widths < minimum) | (widths > 2.4)) or np.any(style[:, 0] != style[:, 1]) or
            not np.isin(style, [PAVED, LAWN, GRAVEL]).all() or not np.isin(rise, [0, RISE_CM]).all() or
            np.any((style == GRAVEL) & (rise > 0))):
        raise ValueError(f'Bad street profile in {key}')
    raised = np.any(rise > 0, axis=1)
    for group, records in yard_groups(yards):
        if group != 36 or not np.any(raised):
            continue
        drive = s.STRtree(plan((records / SCALE).reshape(-1, 3, 3)))
        kerb = inner + (outer - inner) * (0.20 / widths[:, :, None])
        faces = s.polygons(np.concatenate((inner[raised], kerb[raised, ::-1]), axis=1))
        bad = hits(drive, faces)
        if bad.any():
            x, z = inner[raised][bad][0, 0]
            raise ValueError(f'Raised kerb across driveway in {key} at local {x:.2f}, {z:.2f}')


class Walks:
    def __init__(self, streets):
        self.streets = streets
        self.counts = Counter()

    def geometry(self, layers, origin, trees, yards):
        ox, oz = origin
        if not len(self.streets.fronts.query(s.box(ox-45, oz-45, ox+TILE+45, oz+TILE+45))):
            return {}
        deck = Surface(layers['road'])
        if not len(deck.faces):
            return {}
        road = s.union_all(deck.tree.geometries, grid_size=0.02)
        xy, normal, edge, chunk = edges(road)
        kind = self.streets.classify(xy.mean(axis=1) + origin, normal)
        use = kind != 0
        if not np.any(use):
            return {}
        xy, normal, edge, chunk, kind = (x[use] for x in (xy, normal, edge, chunk, kind))
        fixed, drives = obstacles(layers, origin, self.streets, trees, yards)
        paths = s.STRtree(plan(layers['path']))
        asphalt = s.STRtree(np.concatenate((plan(layers['road']), plan(layers['bridge']))))
        def strip(width):
            outer = xy[:, ::-1] + normal[:, None] * np.broadcast_to(width, len(xy))[:, None, None]
            return s.polygons(np.concatenate([xy + normal[:, None]*0.07, outer], axis=1))

        # A separate walk on this side has priority. Do not turn a path across
        # the road into a new parallel footway. Keep the connection flush.
        existing = hits(paths, strip(6.5))
        kind[existing & (kind == PAVED)] = LAWN
        width = np.choose(kind, [0, WIDTH[PAVED], WIDTH[LAWN], WIDTH[GRAVEL]])
        def blocked(width):
            area = strip(width)
            return hits(fixed, area, 0.12) | hits(asphalt, area, 0.02)
        tight = blocked(width)
        width[tight & (kind == PAVED)] = NARROW
        short = tight & blocked(width)
        kind[short & (kind == PAVED)] = LAWN
        width[short] = WIDTH[LAWN]
        valid = ~(short & blocked(width))
        end = xy + normal[:, None] * width[:, None, None]
        valid &= ((end >= 0) & (end <= TILE)).all(axis=(1, 2))
        # Ramp down at marked crossings, clipped path ends, yard aprons and
        # where a side road opens directly beside the kerb.
        access = strip(width)
        drop = (hits(drives, access, 0.15) | hits(paths, strip(0.4), 0.1) |
                hits(self.streets.crossings, s.linestrings(xy + origin), 6) |
                hits(asphalt, s.linestrings(xy + normal[:, None] * 0.8), 0.7))
        # Propagate to both sections at a shared endpoint, including bends.
        joins = np.rint(xy * 50).astype(np.int64) @ [65536, 1]
        low = np.isin(joins, joins[drop]) | (kind == GRAVEL)[:, None]
        lift = np.where(low, 0, RISE_CM)
        # Coalesce clear runs on the same packed edge, without spanning ramps.
        merge = ((edge[1:] == edge[:-1]) & (chunk[1:] == chunk[:-1]) &
                 (kind[1:] == kind[:-1]) & (width[1:] == width[:-1]) &
                 valid[1:] & valid[:-1] & (lift[1:, 1] == lift[:-1, 0]) &
                 (lift[1:, 0] == lift[1:, 1]))
        first = np.flatnonzero(valid & np.r_[True, ~merge])
        last = np.flatnonzero(valid & np.r_[~merge, True])
        ground = Surface(layers['ground'], layers['wood'])
        results = []
        # A long strip cut by a DEM crease can fail even though its short pieces fit.
        # Retry those pieces individually, then keep just a kerb on steep banks.
        for attempt in range(3):
            if not len(first):
                break
            def ends(a):
                return np.stack([a[first, 0], a[last, 1]], axis=1)
            inner = ends(xy)
            outer = ends(end) if attempt < 2 else inner + normal[first, None] * WIDTH[LAWN]
            style = kind[first] if attempt < 2 else np.full(len(first), LAWN)
            ok, rows = drape(deck, ground, inner, outer, normal[first], style, ends(lift))
            results.append(rows[ok])
            if attempt == 0:
                selected = np.zeros(len(xy) + 1, int)
                np.add.at(selected, first[~ok], 1)
                np.add.at(selected, last[~ok]+1, -1)
                first = last = np.flatnonzero(selected.cumsum()[:-1])
            else:
                first = last = first[~ok & (style == PAVED)]
        if not results:
            return {}
        rows = np.concatenate(results)
        length = np.linalg.norm((rows[:, 1] - rows[:, 0])[:, [0, 2]], axis=1)
        kinds = rows[:, 0, 7]
        for k, name in [(PAVED, 'walk'), (LAWN, 'verge'), (GRAVEL, 'shoulder')]:
            self.counts[name] += length[kinds == k].sum().item()
        self.counts['lowered'] += length[(kinds != GRAVEL) & (rows[:, :, 6] == 0).all(axis=1)].sum().item()
        return {37: rows.reshape(-1, FIELDS)}


def drape(deck, ground, inner, outer, normal, kind, lift):
    outer = np.rint(outer * 50) / 50
    inner = np.rint(inner * 50) / 50
    inside = inner - normal[:, None] * 0.025
    y = heights(deck, inside.reshape(-1, 2)).reshape(-1, 2)
    h = heights(ground, outer.reshape(-1, 2)).reshape(-1, 2)
    # Reject retaining walls and hollows. Keep a tighter limit for a paved walk.
    with np.errstate(invalid='ignore'):
        ok = (np.abs(y - h - 0.16) < 0.30).all(axis=1)
        # A cut through a higher bank would bury the paving. A lower lawn
        # can meet the level walking surface along its sloping outer lip.
        ok &= (kind != PAVED) | ((h - y) <= 0.06).all(axis=1)
        ok &= np.abs(heights(ground, outer.mean(axis=1)) - h.mean(axis=1)) <= 0.03
        ok &= np.abs(heights(deck, inside.mean(axis=1)) - y.mean(axis=1)) <= 0.02
    rows = np.stack([inner[:, :, 0], y, inner[:, :, 1], outer[:, :, 0], h, outer[:, :, 1],
                     lift, np.broadcast_to(kind[:, None], lift.shape)], axis=2)
    return ok, rows
