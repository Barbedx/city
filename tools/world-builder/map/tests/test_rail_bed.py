"""A long straight track over a hollow, and a region tile with a non-flat seam."""
import math
import sys
from pathlib import Path

import mapbox_earcut
import numpy as np
import pytest
from shapely import LineString, Polygon, STRtree, box, unary_union

GENERATOR = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(GENERATOR))
import rail_bed  # noqa: E402


def test_city_bed_follows_every_face_even_without_intermediate_osm_nodes():
    # A 640 m straight with a 1.2 m hollow. The two OSM endpoints are level.
    heights = [[abs(i - 10) * 0.12 for i in range(21)] for _ in range(21)]
    way = dict(type='way', id=1, tags={'railway': 'rail'},
               geometry=[dict(lon=x, lat=0) for x in (-320, 320)])
    ns = dict(math=math, np=np, mapbox_earcut=mapbox_earcut, Polygon=Polygon, box=box,
              LineString=LineString, STRtree=STRtree, unary_union=unary_union,
              GRID=20, HALF_X=320, HALF_Z=320, cell_x=32, cell_z=32, heights=heights,
              water_bodies=[], osm={'elements': [way]}, xy=lambda x, z: (x, z),
              mesh_height=lambda x, z: abs(x) * 0.12 / 32)
    for stage in ('03_polygons', '08_street_surfaces', '25_railway_landmarks'):
        source = GENERATOR / 'stages' / (stage + '.py')
        exec(compile(source.read_text(), str(source), 'exec'), ns)
        if stage == '08_street_surfaces':
            ns['add_oriented'] = ns['add_triangle']
    groups = ns['groups']
    bed = groups['rail_ballast']
    rail_bed.check_ballast(bed, ns['mesh_height'], math.hypot(32, 32))
    assert sum(Polygon([p[::2] for p in t]).area for t in bed) == pytest.approx(640 * 4.2)
    assert min(p[1] for t in bed for p in t) == pytest.approx(0.12)
    assert min(p[1] for t in groups['rail_metal'] for p in t) == pytest.approx(0.30)
    for t in groups['rail_sleeper']:
        assert {round(p[2], 1) for p in t} == {-1.3, 1.3}


def test_bad_ballast_fails_generation_even_when_vertices_are_at_the_right_height():
    tri = [(-5, 1.12, 0), (5, 1.12, 0), (5, 1.12, 2)]
    with pytest.raises(ValueError, match='height error'):
        rail_bed.check_ballast([tri], lambda x, z: abs(x) / 5, 15)
    with pytest.raises(ValueError, match='edge exceeds'):
        rail_bed.check_ballast([tri], lambda x, z: 1, 8)


def test_region_rails_follow_real_seam_faces_in_both_directions():
    # A 2 m peak on the refined boundary, absent from the coarse DEM.
    positions = [0, 0, 0, 5, 2, 0, 10, 0, 0, 0, 0, 10, 10, 0, 10]
    indices = [0, 3, 1, 1, 3, 4, 1, 4, 2]
    bed = box(0, 0, 10, 4)
    for order in (indices, indices[::-1]):
        tris = list(rail_bed.drape_region(bed, positions, order))
        assert sum(Polygon([p[::2] for p in t]).area for t in tris) == pytest.approx(bed.area)
        assert max(p[1] for t in tris for p in t) == pytest.approx(2.12)
        rail_bed.check_ballast(tris, lambda x, z: min(x, 10 - x, (10 - z) / 2) * 0.4, 15)


def test_bridge_cut_preserves_the_approach_plane_and_texture():
    import bridge_cut
    deck = bridge_cut.footprint([dict(half_w=1, samples=[
        (2, 0, 0, 1, 0, 0), (2, 4, 0, 1, 0, 0)])])
    tri = [(0, 0, 0), (4, 4, 0), (0, 8, 4)]
    pieces, textures = bridge_cut.subtract(deck, [tri], [[(0, 0), (1, 0), (0, 1)]])
    assert len(pieces) == len(textures) > 1
    assert sum(Polygon([p[::2] for p in t]).area for t in pieces) == pytest.approx(4)
    for face, uv in zip(pieces, textures):
        assert Polygon([p[::2] for p in face]).exterior.is_ccw
        for (x, y, z), (u, v) in zip(face, uv):
            assert y == pytest.approx(x + 2*z)
            assert (u, v) == pytest.approx((x/4, z/4))


def test_outer_road_matches_the_rendered_city_grade_only_at_the_seam():
    from region_surface import CityEdge
    edge = CityEdge([dict(material='road_minor', triangles=[
        [(0, 9, 10), (4, 11, 10), (2, 10, 8)]])], 10)
    assert edge.match(3, 7, 10) == (3, 10.5, 10)
    assert edge.match(3, 7, 11) == (3, 7, 11)
    assert edge.match(-9, 7, 10) == (-9, 7, 10)


def test_shared_road_bend_closes_the_outer_wedge_only():
    from shapely import Point
    import road_joins

    # Flat ends of two primary ways at the northbound H-12 bend. Rounding the
    # navigation node to centimetres put the route just inside the uncovered wedge.
    a = (2583.680456, -3576.936211)
    b = (2591.315563, -3584.853310)
    c = (2598.602327, -3595.169864)
    ends = [(a, b, 9), (b, c, 9)]
    roads = [('road_major', .209, LineString([p, q]).buffer(r, cap_style='flat'), None)
             for p, q, r in ends]
    node = Point(2591.32, -3584.85)
    original = unary_union([s[2] for s in roads])
    assert not original.covers(node)
    pieces = list(road_joins.joined_pieces(roads, ends))
    assert len(pieces) == 1
    patch = pieces[0][2]
    assert patch.covers(node)
    assert patch.intersection(original).area < 1e-8
    assert not list(road_joins.joined_pieces(roads[:1], ends[:1]))
