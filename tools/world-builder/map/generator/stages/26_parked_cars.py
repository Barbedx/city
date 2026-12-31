# --- parked cars along the kerb, reusing the kit recipe dimensions ------------
PARK_KINDS = {'residential', 'unclassified', 'living_street', 'service', 'secondary', 'tertiary'}
CAR_SPECS = props_kit.CAR_SPECS
CAR_COLOURS = ('car_white', 'car_silver', 'car_dark', 'car_red', 'car_blue', 'car_green',
               'car_beige', 'car_brown')
CAR_VARIANTS = ('lada', 'hatch', 'sedan', 'van')
PARKED_CAP = 3200


def add_parked_car(cx, cz, ux, uz, base, variant, colour):
    # Parametric low-poly body (props.py): sloped glass cabin, painted roof, tucked wheels, lamps.
    return props_kit.add_car(add_triangle, cx, cz, ux, uz, base, variant, colour)


def car_footprint_clear(cx, cz, ux, uz, half_l, half_w, margin_road=True):
    """Car rectangle stays off the asphalt and out of every building footprint."""
    wx, wz = -uz, ux
    probes = ((0.0, 0.0), (half_l, half_w), (half_l, -half_w), (-half_l, half_w), (-half_l, -half_w),
              (half_l, 0.0), (-half_l, 0.0), (0.0, half_w), (0.0, -half_w))
    for a, b in probes:
        px, pz = cx + ux * a + wx * b, cz + uz * a + wz * b
        point = Point(px, pz)
        if margin_road and asphalt_guard is not None and asphalt_guard.contains(point):
            return False
        if building_obstacle is not None and building_obstacle.contains(point):
            return False
        if building_guard is not None and building_guard.contains(point):
            return False
    return True


def car_near(cx, cz, radius):
    key = (int(cx // 5), int(cz // 5))
    reach = int(radius // 5) + 1
    for ix in range(key[0] - reach, key[0] + reach + 1):
        for iz in range(key[1] - reach, key[1] + reach + 1):
            for other in car_cells.get((ix, iz), ()):
                if math.hypot(cx - other[0], cz - other[1]) < radius:
                    return True
    return False


# WT-118: canopies of `map/sources/areas` — a covered area on posts (a tent cafe). The roof is the
# outline cut into stripes along x, two colours in turn; a post every ~5.5 m just inside the edge;
# an optional kiosk against a wall, the only part a car collides with.
for _canopy in _missing_areas_canopies:
    _poly = Polygon(_canopy['poly']).buffer(0)
    if _poly.is_empty or _poly.geom_type != 'Polygon':
        print('canopy skipped', _canopy.get('id'), flush=True)
        continue
    _base = max(terrain_at(_vx, _vz, heights, cell_x, cell_z) for _vx, _vz in _poly.exterior.coords)
    _top = _base + float(_canopy['height'])
    _minx, _minz, _maxx, _maxz = _poly.bounds
    _stripe = float(_canopy['stripe'])
    _n = 0
    _x = _minx
    while _x < _maxx - 0.01:
        _piece = _poly.intersection(box(_x, _minz - 1, min(_x + _stripe, _maxx), _maxz + 1))
        _parts = list(_piece.geoms) if hasattr(_piece, 'geoms') else [_piece]
        for _g in _parts:
            if not _g.is_empty and _g.geom_type == 'Polygon' and _g.area > 0.2:
                flat_roof(_g, _top, _canopy['roof'][_n % len(_canopy['roof'])])
        _n += 1
        _x += _stripe
    _inner = _poly.buffer(-0.7)
    if not _inner.is_empty:
        _ring = (_inner.geoms[0] if hasattr(_inner, 'geoms') else _inner).exterior
        _count = max(3, int(math.ceil(_ring.length / 5.5)))
        for _k in range(_count):
            _pt = _ring.interpolate((_k + 0.5) * _ring.length / _count)
            _ground = terrain_at(_pt.x, _pt.y, heights, cell_x, cell_z)
            add_obox(_canopy['post']['material'], _pt.x, _pt.y, _ground - 0.3, _top,
                     1.0, 0.0, _canopy['post']['half'], _canopy['post']['half'], 'lr+-')
    _kiosk = _canopy.get('kiosk')
    if _kiosk:
        _kx, _kz = _kiosk['x'], _kiosk['z']
        _kbase = terrain_at(_kx, _kz, heights, cell_x, cell_z)
        _ux, _uz = _kiosk['axis']
        _ul = math.hypot(_ux, _uz) or 1.0
        _ux, _uz = _ux / _ul, _uz / _ul
        _hl, _hw, _kh = _kiosk['length'] / 2, _kiosk['width'] / 2, _kiosk['height']
        add_obox('landmark_trim', _kx, _kz, _kbase - 0.3, _kbase + _kh, _ux, _uz, _hl, _hw, OBOX_NO_BOTTOM)
        add_obox('roof_flat', _kx, _kz, _kbase + _kh, _kbase + _kh + 0.22, _ux, _uz, _hl + 0.25, _hw + 0.25,
                 OBOX_NO_BOTTOM)
        # Serving window on the street side (the +w face of the box).
        add_obox('landmark_glass', _kx, _kz, _kbase + 1.0, _kbase + 2.3, _ux, _uz, _hl * 0.55, _hw + 0.03, '+')
        _corners = [(_kx + _sx * _ux * _hl - _sz * _uz * _hw, _kz + _sx * _uz * _hl + _sz * _ux * _hw)
                    for _sx, _sz in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        drive_buildings.append([round(_v, 2) for _c in _corners for _v in _c]
                               + [round(_kbase, 2), round(_kbase + _kh + 0.22, 2)])
        building_ids.append(None)
    print('canopy', _canopy.get('id'), 'stripes', _n, 'area', round(_poly.area), flush=True)
