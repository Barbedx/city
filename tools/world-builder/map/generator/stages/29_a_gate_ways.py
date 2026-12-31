# The strip between a gate and the street stays free: lamps step aside here, cars, poles and trees later.
import gate_ways as gate_ways_kit

gate_ways = gate_ways_kit.GateWays(
    [front for front in plot_fronts if front and front['gated']],
    lambda x, z: (nearest_road(x, z, max_dist=30) or (0.0,))[0])

for _i, (x, z, tx, tz, side, height) in enumerate(lamp_posts):
    x, z = gate_ways.step_aside(x, z, tx, tz, lambda px, pz: not blocked(px, pz)) or (x, z)
    base = terrain_at(x, z, heights, cell_x, cell_z)
    props_kit.add_street_lamp(add_triangle, x, z, base, tx, tz, tz * side, -tx * side, height=height)
    lamp_sites[_i] = (x, z)

# A bench of the house beside its gate, back to the fence, where the verge has room for the legs.
GATE_BENCH_SHARE = 0.12
GATE_BENCH_OUT_M = 0.45      # from the fence to the middle of the seat
GATE_BENCH_ROOM_M = 1.2      # from the fence to the asphalt
gate_benches = []
for plot, front in zip(private_plots, plot_fronts):
    if not front or not front['gated']:
        continue
    _hit = nearest_road(*front['gate_mid'], kinds=PRIVATE_STREETS, max_dist=20)
    if _hit is None:
        continue
    _share = STREET_CHOICES.get(_hit[1]['id'], {}).get('gateBenches', GATE_BENCH_SHARE)
    if house_hash(plot['seed'], 57) >= _share:
        continue
    _nx, _nz = front['out']
    (_wx, _wz), (_ex, _ez) = front['gate_a'], front['a']
    _room = math.dist((_wx, _wz), (_ex, _ez))
    if _room < 2.6 or _hit[0] - _hit[1]['drawWidth'] / 2 < GATE_BENCH_ROOM_M:
        continue
    _ux, _uz = (_ex - _wx) / _room, (_ez - _wz) / _room
    _bx, _bz = _wx + _ux * 1.4 + _nx * GATE_BENCH_OUT_M, _wz + _uz * 1.4 + _nz * GATE_BENCH_OUT_M
    if blocked(_bx, _bz) or gate_ways.taken(_bx, _bz, 0.9):
        continue
    if -_uz * _nx + _ux * _nz < 0:   # the back of the bench is on its -w side
        _ux, _uz = -_ux, -_uz
    props_kit.add_bench(add_triangle, _bx, _bz, _ux, _uz, terrain_at(_bx, _bz, heights, cell_x, cell_z))
    gate_benches.append((_bx, _bz))
print('gate ways', len(gate_ways.shapes), 'gate benches', len(gate_benches), flush=True)
