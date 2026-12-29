"""Close the outside wedge where two flat-ended OSM ways meet on a bend."""
from collections import defaultdict

import shapely


def joined_pieces(pieces, ends):
    """Keep dead ends flat and never overlay a second coplanar road surface."""
    shared = defaultdict(list)
    for i, (a, b, radius) in enumerate(ends):
        if pieces[i][0] == 'path' or a == b:
            continue
        for point in (a, b):
            shared[point].append((i, radius))
    tree = shapely.STRtree([piece[2] for piece in pieces])
    for (x, z), links in shared.items():
        if len(links) < 2:
            continue
        i, radius = min(links, key=lambda link: link[1])
        material, lift, poly, uv = pieces[i]
        patch = shapely.Point(x, z).buffer(radius, quad_segs=6)
        for other in tree.query(patch, predicate='intersects'):
            patch = patch.difference(pieces[int(other)][2])
            if patch.is_empty:
                break
        if patch.area > 1e-5:
            yield material, lift, patch, uv
