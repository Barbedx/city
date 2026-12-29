# --- railway, station, trains, churches, bus stops, civic signs --------------
def add_gable(material, cx, cz, y, ux, uz, half_len, half_wid, rise):
    wx, wz = -uz, ux
    e0 = (cx - ux * half_len - wx * half_wid, y, cz - uz * half_len - wz * half_wid)
    e1 = (cx + ux * half_len - wx * half_wid, y, cz + uz * half_len - wz * half_wid)
    e2 = (cx + ux * half_len + wx * half_wid, y, cz + uz * half_len + wz * half_wid)
    e3 = (cx - ux * half_len + wx * half_wid, y, cz - uz * half_len + wz * half_wid)
    r0 = (cx - ux * half_len, y + rise, cz - uz * half_len)
    r1 = (cx + ux * half_len, y + rise, cz + uz * half_len)
    add_triangle(material, e0, e1, r1)
    add_triangle(material, e0, r1, r0)
    add_triangle(material, e2, e3, r0)
    add_triangle(material, e2, r0, r1)
    add_triangle(material, e0, r0, e3)
    add_triangle(material, e1, e2, r1)

def add_spire(material, cx, cz, y, ux, uz, half, height):
    wx, wz = -uz, ux
    b = [
        (cx - ux * half - wx * half, y, cz - uz * half - wz * half),
        (cx + ux * half - wx * half, y, cz + uz * half - wz * half),
        (cx + ux * half + wx * half, y, cz + uz * half + wz * half),
        (cx - ux * half + wx * half, y, cz - uz * half + wz * half),
    ]
    apex = (cx, y + height, cz)
    for i in range(4):
        add_triangle(material, b[i], b[(i + 1) % 4], apex)

def add_cross(material, x, z, y):
    add_box(material, x, y, z, 0.14, 1.45, 0.14)
    add_box(material, x, y + 0.95, z, 0.72, 0.14, 0.14)

import rail_bed


def rail_samples(line):
    length = line.length
    if length < 0.5:
        return []
    count = max(2, math.ceil(length / rail_bed.STEP_M) + 1)
    return [line.interpolate(length * i / (count - 1)) for i in range(count)]

# Railway tracks.
rail_length = 0.0
rail_ways = []
rail_way_ids = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] == 'way' and tags.get('railway') in ('rail', 'light_rail', 'narrow_gauge'):
        pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
        if len(pts) >= 2:
            rail_ways.append((tags, pts, LineString(pts)))
            rail_way_ids.append(element['id'])
for tags, pts, line in rail_ways:
    rail_length += line.length
    ballast = line.buffer(2.1, cap_style=2, join_style=2)
    # Never triangulate a whole line across a valley. Follow every terrain face.
    drape_polygon('rail_ballast', ballast, rail_bed.BALLAST_M)
    samples = rail_samples(line)
    for i, point in enumerate(samples):
        prev = samples[max(0, i - 1)]
        nxt = samples[min(len(samples) - 1, i + 1)]
        dx, dz = nxt.x - prev.x, nxt.y - prev.y
        length = math.hypot(dx, dz)
        if length < 0.01:
            continue
        ux, uz = dx / length, dz / length
        a, b, c, d = rail_bed.sleeper(point.x, point.y, ux, uz, mesh_height)
        add_oriented('rail_sleeper', a, b, c)
        add_oriented('rail_sleeper', a, c, d)
    for p0, p1 in zip(samples, samples[1:]):
        dx, dz = p1.x - p0.x, p1.y - p0.y
        length = math.hypot(dx, dz)
        if length < 0.01:
            continue
        rx, rz = -dz / length, dx / length
        for side in (-0.76, 0.76):
            a, b, c, d = [(p.x + rx * off, mesh_height(p.x, p.y) + rail_bed.HEAD_M, p.y + rz * off)
                          for p, off in ((p0, side - 0.05), (p0, side + 0.05),
                                         (p1, side + 0.05), (p1, side - 0.05))]
            add_oriented('rail_metal', a, b, c)
            add_oriented('rail_metal', a, c, d)
rail_bed.check_ballast(groups.get('rail_ballast', []), mesh_height, math.hypot(cell_x, cell_z))
print('railway', len(rail_ways), 'ways', round(rail_length), 'm', flush=True)
