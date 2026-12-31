# What stands along every street, as rows of numbers for `street_audit.py`. It places nothing.
_plots = []
for _plot, _front in zip(private_plots, plot_fronts):
    _row = {'x': _plot['cx'], 'z': _plot['cz'], 'house': [_plot['ux'], _plot['uz']], 'number': _plot['number']}
    if _front:
        _row.update({key: _front[key] for key in ('out', 'a', 'b', 'gated', 'gate_a', 'gate_mid', 'gate_b', 'height')})
        _row['kit'] = _front['kit'][0]
    _plots.append(_row)


def _rounded(value):
    if isinstance(value, float):
        return round(value, 2)
    if isinstance(value, dict):
        return {key: _rounded(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_rounded(item) for item in value]
    return value


_pavement = {}
for _index, _record in enumerate(way_records):   # way_records and road_segments grow together
    if _record['kind'] in SIDEWALK_KINDS:
        _pavement[_index] = 'dirt' if _index in private_road_segments else 'paved'
(ROOT / 'street-layout.json').write_text(json.dumps(_rounded({
    'roads': [{'id': road_ref(rec['id']) or str(rec['id']), 'kind': rec['kind'], 'name': rec['name'],
               'pts': [list(p) for p in rec['pts']], 'width': rec.get('drawWidth', rec['width']),
               'surface': rec.get('surface'), 'oneway': rec.get('oneway', False), 'class': rec.get('class'), 'walk': rec.get('walk', _pavement.get(i, 'none'))}
              for i, rec in enumerate(way_records)],
    'plots': _plots,
    'signs': sign_records,
    'plates': plate_records,
    'lamps': lamp_sites, 'poles': pole_sites, 'gateBenches': globals().get('gate_benches', []),
    'signals': [[head['x'], head['z'], head['nx'], head['nz']] for head in signal_heads],
    'dashes': [[poly.centroid.x, poly.centroid.y] for poly, _tris in lane_dashes],
    'bumps': drive_bumps, 'cars': drive_cars,
    'trees': [[row[0], row[2], row[3], row[4]] for row in instanced_trees], 'treeSites': tree_row_ranges,
    'rivers': [[[list(p) for p in part.exterior.coords] for part in getattr(body['poly'], 'geoms', [body['poly']])]
               for body in water_bodies if body['kind'] == 'river'],
}), ensure_ascii=False, separators=(',', ':')))
