"""Subtract only the rendered footprint; deleting whole faces opens holes at ramp ends."""
import numpy as np
import shapely


def footprint(records):
    pieces = []
    for record in records:
        w = record['half_w']
        rows = [((x + rx*w, z + rz*w), (x - rx*w, z - rz*w))
                for x, z, _, rx, rz, _ in record['samples']]
        for (a, b), (c, d) in zip(rows, rows[1:]):
            pieces.extend((shapely.Polygon([a, c, d]), shapely.Polygon([a, d, b])))
    shape = shapely.union_all(pieces)
    shapely.prepare(shape)
    return shape


def subtract(deck, triangles, uvs):
    if not triangles or deck.is_empty:
        return triangles, uvs
    coords = np.asarray(triangles)[:, :, ::2]
    faces = shapely.polygons(coords)
    hits = shapely.intersects(deck, faces)
    result, tex = [], []
    for i, tri in enumerate(triangles):
        uv = uvs[i] if uvs is not None else None
        if not hits[i] or not faces[i].area:
            result.append(tri)
            if uvs is not None:
                tex.append(uv)
            continue
        # Interpolate the original plane and UVs. Keep the source winding on both sides.
        origin = coords[i, 0]
        basis = coords[i, 1:] - origin
        winding = np.linalg.det(basis)
        if abs(winding) < 1e-10:
            continue
        inverse = np.linalg.inv(basis)
        for piece in shapely.constrained_delaunay_triangles(faces[i].difference(deck)).geoms:
            if piece.area < 1e-8:
                continue
            p = shapely.get_coordinates(piece)[:3]
            if np.linalg.det(p[1:] - p[0]) * winding < 0:
                p = p[::-1]
            ab = (p - origin) @ inverse
            weights = np.column_stack((1 - ab.sum(axis=1), ab))
            result.append([tuple(row) for row in (weights @ tri).tolist()])
            if uvs is not None:
                tex.append(None if uv is None else [tuple(row) for row in (weights @ uv).tolist()])
    return result, tex if uvs is not None else None
