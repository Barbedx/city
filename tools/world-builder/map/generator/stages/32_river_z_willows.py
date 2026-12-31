# Willows and low bushes where a river bank is bare: clumps with open meadow between them, never a row.
SHORE_STEP_M = 9.0
SHORE_NEAREST_M, SHORE_FARTHEST_M = 3.0, 17.0
SHORE_CLUMP_M = 70.0         # a clump and the gap after it
SHORE_CLUMP_SHARE = 0.6
SHORE_TREE_ROOM_M = 5.0
WILLOW = TREE_SPECIES.index('willow')

_shore_ground = unary_union([water_union, drive_area.buffer(3.0)] + [LineString(pts).buffer(width / 2 + 1.5)
                             for kind, pts, width in road_segments if len(pts) >= 2])
shapely.prepare(_shore_ground)
_grown = STRtree(shapely.points([(row[0], row[2]) for row in instanced_trees]))
_planted = {}
shore_plants = {'willows': 0, 'bushes': 0}
for _ring in shapely.get_parts(river_union.simplify(1.0).boundary):
    _count = int(_ring.length // SHORE_STEP_M)
    for _k in range(_count):
        _s = (_k + 0.5) * SHORE_STEP_M
        _at, _next = _ring.interpolate(_s), _ring.interpolate(min(_ring.length, _s + 1.0))
        _clump = house_hash(int(_s // SHORE_CLUMP_M) * 7919 + int(_ring.length), 71)
        if _clump > SHORE_CLUMP_SHARE:
            continue
        _seed = int(abs(_at.x * 31.0 + _at.y * 17.0) * 10)
        _tx, _tz = _next.x - _at.x, _next.y - _at.y
        _length = math.hypot(_tx, _tz) or 1.0
        _off = SHORE_NEAREST_M + (SHORE_FARTHEST_M - SHORE_NEAREST_M) * house_hash(_seed, 72) ** 1.5
        for _side in (1, -1):   # one of them is the water
            _x = _at.x - _tz / _length * _side * _off + (house_hash(_seed, 73) - 0.5) * 6
            _z = _at.y + _tx / _length * _side * _off + (house_hash(_seed, 74) - 0.5) * 6
            _spot = Point(_x, _z)
            if (abs(_x) > HALF_X or abs(_z) > HALF_Z or shapely.intersects(_shore_ground, _spot)
                    or building_guard.contains(_spot) or river_union.distance(_spot) < SHORE_NEAREST_M - 1):
                continue
            _cell = (int(_x // SHORE_TREE_ROOM_M), int(_z // SHORE_TREE_ROOM_M))
            if _cell in _planted or len(_grown.query(_spot, predicate='dwithin', distance=SHORE_TREE_ROOM_M)):
                continue
            _bush = house_hash(_seed, 75) < 0.55
            _scale = 0.3 + 0.2 * house_hash(_seed, 76) if _bush else 0.75 + 0.5 * house_hash(_seed, 76)
            if record_instanced_tree(_x, terrain_at(_x, _z, heights, cell_x, cell_z), _z, _scale, WILLOW):
                _planted[_cell] = True
                shore_plants['bushes' if _bush else 'willows'] += 1
print('river bank plants', shore_plants, flush=True)
