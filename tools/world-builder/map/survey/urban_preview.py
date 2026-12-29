"""Static, offline plan views for comparing the same street samples across builds."""
from html import escape

import shapely as s

COLOURS = {
    'apartments': ('#709cff', 'Багатоквартирні'), 'detached': ('#59bf90', 'Садиби'),
    'commercial': ('#e7a55d', 'Торгівля й офіси'), 'utility': ('#9682bd', 'Господарські'),
    'unknown': ('#536778', 'Невизначені'), 'other': ('#c3c9d3', 'Інші'),
}
LABELS = {'centre': 'Центр', 'apartments': 'Багатоквартирна забудова', 'detached': 'Приватний сектор'}


def ring_path(ring):
    return 'M' + ' '.join(f'{x:.2f},{z:.2f}' for x, z in ring.coords) + 'Z'


def path(shape):
    return ''.join(ring_path(ring) for p in s.get_parts(shape) if p.geom_type == 'Polygon'
                   for ring in (p.exterior, *p.interiors))


def preview(target, sites, model, space, records):
    name = {'sumy': 'Суми', 'poltava': 'Полтава'}.get(target, target)
    out = ['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="540" viewBox="0 0 1440 540"',
           ' font-family="DejaVu Sans,sans-serif" fill="#f8f9fc" fill-rule="evenodd">',
           '<rect width="1440" height="540" fill="#101d29"/>',
           f'<text x="24" y="40" font-size="26" font-weight="bold">{escape(name)} · Аналіз забудови</text>',
           '<path d="M1110 33h36" stroke="#9effff" stroke-width="4"/>',
           '<text x="1158" y="38" font-size="16">Імовірний вуличний фасад</text>']
    for j, (colour, label) in enumerate(COLOURS.values()):
        x = 24 + j * 236
        out.append(f'<rect x="{x}" y="64" width="16" height="16" rx="3" fill="{colour}"/>'
                   f'<text x="{x+24}" y="78" font-size="16">{label}</text>')
    for j, site in enumerate(sites):
        label = LABELS.get(site['site'], site['site'])
        x, z, _ = site['camera']
        bounds = s.box(x-114, z-80, x+114, z+80)
        out.append(f'<g transform="translate({24+j*468},0)"><text y="121" font-size="19" '
                   f'font-weight="bold">{escape(label)}</text>'
                   f'<svg y="137" width="456" height="320" viewBox="{x-114} {z-80} 228 160" overflow="hidden">'
                   f'<rect x="{x-114}" y="{z-80}" width="228" height="160" fill="#1a3040"/>')
        for k in sorted(space.streets.query(bounds, predicate='intersects')):
            road = space.streets.geometries[k].intersection(bounds)
            out.append(f'<path d="{path(road)}" fill="#3c5061"/>')
        walls = []
        for i in sorted(space.buildings.query(bounds, predicate='intersects')):
            shape = model.items[i].shape
            if i not in records:  # A footprint can extend into view from outside the sample.
                out.append(f'<path d="{path(shape)}" fill="none" stroke="#536778" stroke-width="0.5"/>')
                continue
            data = records[i]
            colour = COLOURS.get(data['use'], COLOURS['other'])[0]
            out.append(f'<path d="{path(shape)}" fill="{colour}" stroke="#101d29" stroke-width="0.35">'
                       f'<title>OSM {escape(data["id"])} · {data["heightM"]:g} м</title></path>')
            if data['front']:
                (ax, az), (bx, bz) = data['front']['wall']
                walls.append(f'M{ax},{az}L{bx},{bz}')
        out.append(f'<path d="{"".join(walls)}" stroke="#9effff" stroke-width="1"/>'
                   f'<circle cx="{x}" cy="{z}" r="2.5" fill="#fff" stroke="#101d29"/></svg>'
                   f'<text y="484" font-size="16">У радіусі 160 м: {site["buildings"]} будівель · '
                   f'{site["fronts"]} фасадів</text></g>')
    out.append('<text x="24" y="522" fill="#a9c0d3" font-size="14">© OpenStreetMap contributors · '
               'World Builder · Біла точка — позиція камери. Північ угорі.</text></svg>')
    return '\n'.join(out)
