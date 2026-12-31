# Cars along the kerb and on the lots. After the plots: nobody parks across a gate.
PRIVATE_CAR_SHARE = 0.4
_yard_sides = [LineString(side) for side in fence_segments]
_yard_tree = STRtree(_yard_sides)


def behind_fence(x, z, road_x, road_z):
    """A fence stands between the place and the road, or runs through the car."""
    way = LineString([(road_x, road_z), (x, z)]).union(Point(x, z).buffer(1.1))
    return len(_yard_tree.query(way, predicate='intersects')) > 0


car_cells = {}
parked = 0
for way_index, rec in enumerate(way_records):
    if parked >= PARKED_CAP or rec['kind'] not in PARK_KINDS or rec['width'] < 4.5:
        continue
    pts = rec['pts']
    if len(pts) < 2:
        continue
    line = LineString(pts)
    length = line.length
    if length < 26 or rec['class'] == 'lane':   # no room beside the wheel tracks of a lane
        continue
    half_road = rec.get('drawWidth', rec['width']) / 2
    for k in range(max(1, int(length // 24))):
        if parked >= PARKED_CAP:
            break
        s_along = (k + 0.5) * length / max(1, int(length // 24))
        p = line.interpolate(s_along)
        q0 = line.interpolate(max(0.0, s_along - 1.0))
        q1 = line.interpolate(min(length, s_along + 1.0))
        tx, tz = q1.x - q0.x, q1.y - q0.y
        tlen = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tlen, tz / tlen
        rx, rz = -tz, tx
        for side in (1, -1):
            if parked >= PARKED_CAP:
                break
            seed = (way_index * 92821 + k * 68917 + (side + 2) * 31337) & 0x7fffffff
            # Density follows the player: the centre reads as a city, the outskirts stay quiet.
            distance_to_spawn = math.hypot(p.x - 573.9, p.y - 356.9)
            chance = 32 if distance_to_spawn < 1500 else (20 if distance_to_spawn < 3000 else 8)
            if way_index in private_road_segments:
                chance *= PRIVATE_CAR_SHARE   # there the cars stand in the yards
            if seed % 100 >= chance:
                continue
            variant = CAR_VARIANTS[seed % len(CAR_VARIANTS)]
            car_length, width, _ = CAR_SPECS[variant]
            # Parked tight against the kerb, wholly outside the drawn asphalt (no lane blocked).
            offset = half_road + 0.34 + width / 2 + (seed % 4) * 0.03
            cx, cz = p.x + rx * side * offset, p.y + rz * side * offset
            if not car_footprint_clear(cx, cz, tx, tz, car_length / 2, width / 2):
                continue
            if river_limit is not None and river_limit.contains(Point(cx, cz)):
                continue
            if any(math.hypot(cx - q[0], cz - q[1]) < 12.0 for q in unique_crossings):
                continue
            if any(line.distance(Point(cx, cz)) < 6.0 for line in (rail[2] for rail in rail_ways)):
                continue
            if car_near(cx, cz, 5.0):
                continue
            if gate_ways.taken(cx, cz, car_length / 2) or behind_fence(cx, cz, p.x, p.y):
                continue
            base = terrain_at(cx, cz, heights, cell_x, cell_z)
            if abs(terrain_at(cx + tx * 2, cz + tz * 2, heights, cell_x, cell_z) - base) > 0.55:
                continue
            add_parked_car(cx, cz, tx, tz, base + 0.02, variant,
                           CAR_COLOURS[(seed // 4) % len(CAR_COLOURS)])
            drive_cars.append([round(cx, 2), round(cz, 2), round(tx, 4), round(tz, 4),
                               round(car_length, 2), round(width, 2)])
            car_cells.setdefault((int(cx // 5), int(cz // 5)), []).append((cx, cz))
            parked += 1
print('parked cars', parked, flush=True)

# WT-115: parking rows of `map/sources/areas` (lots OSM does not have). Car centres stand along a
# line every `spacing` metres, each turned along `facing`; `occupancy` per cent of them exist.
# Outside PARKED_CAP: the street cap is spent before it reaches the outskirts.
lot_cars = 0
_street_cars = len(drive_cars)
for _lot in _missing_areas_parking:
    (_ax, _az), (_bx, _bz) = _lot['centres']
    _len = math.hypot(_bx - _ax, _bz - _az)
    if _len < _lot['spacing']:
        continue
    _ux, _uz = (_bx - _ax) / _len, (_bz - _az) / _len
    _nx, _nz = _lot['facing']
    _fn = math.hypot(_nx, _nz) or 1.0
    _nx, _nz = _nx / _fn, _nz / _fn
    for _i in range(int(_len // _lot['spacing']) + 1):
        # multiply-xor mix: neighbouring bays must not share the low digits of the seed
        _h = (int(abs(_ax * 100 + _az * 100)) + _i * 0x9E3779B1) & 0xffffffff
        _seed = ((_h * 2654435761) ^ (_h >> 13)) & 0x7fffffff
        if _seed % 100 >= _lot['occupancy']:
            continue
        _s = min(_len, max(0.0, (_i + 0.5) * _lot['spacing']))
        _cx = _ax + _ux * _s
        _cz = _az + _uz * _s
        if blocked(_cx, _cz):
            continue
        # Street cars only: the bays of this row are 2.8 m apart by design.
        if any(math.hypot(_cx - _q[0], _cz - _q[1]) < 5.0 for _q in drive_cars[:_street_cars]):
            continue
        _variant = CAR_VARIANTS[_seed % len(CAR_VARIANTS)]
        add_parked_car(_cx, _cz, _nx, _nz, terrain_at(_cx, _cz, heights, cell_x, cell_z) + 0.02,
                       _variant, CAR_COLOURS[(_seed // 4) % len(CAR_COLOURS)])
        _l, _w, _ = CAR_SPECS[_variant]
        drive_cars.append([round(_cx, 2), round(_cz, 2), round(_nx, 4), round(_nz, 4),
                           round(_l, 2), round(_w, 2)])
        car_cells.setdefault((int(_cx // 5), int(_cz // 5)), []).append((_cx, _cz))
        lot_cars += 1
print('lot cars', lot_cars, flush=True)

