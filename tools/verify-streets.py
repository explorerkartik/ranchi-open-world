"""Run from repository root with the Geofabrik Eastern Zone PBF, osmium and Shapely 2.
Compare original road polylines before the game merges parallel carriageways.
"""
import json
import math
import sys
from pathlib import Path

import osmium as osm
import shapely as geo

center = geo.Point(1595.2, -3846)
radius = 10000
scale = 111320 * math.cos(math.radians(23.3441))
roads = [r for path in sorted(Path('map-data').glob('roads-*.json'))
         for r in json.loads(path.read_text())]
lines = [geo.LineString(list(zip(p[::2], p[1::2]))) for _, _, p, *_ in roads]
inside = {i for i, line in enumerate(lines) if line.distance(center) <= radius}
tree = geo.STRtree(lines)
matched, refs, paths, extras = {}, {}, [], []
names = {}
source = (osm.FileProcessor(sys.argv[1], osm.osm.NODE | osm.osm.WAY)
          .with_locations('flex_mem').with_filter(osm.filter.EntityFilter(osm.osm.WAY))
          .with_filter(osm.filter.KeyFilter('highway')))


def flat(line):
    return [round(v, 1) for xy in line.coords for v in xy]


for way in source:
    if len(way.nodes) < 2:
        continue
    # Reject ways outside the Ranchi bounding box before constructing geometry.
    if not any(23.28 < n.lat < 23.48 and 85.22 < n.lon < 85.43 for n in way.nodes):
        continue
    line = geo.LineString([((n.lon-85.3096)*scale, (23.3441-n.lat)*110574) for n in way.nodes])
    if line.distance(center) > radius:
        continue
    name = way.tags.get('name') or way.tags.get('name:en')
    ref = way.tags.get('ref')
    kind = way.tags['highway']
    hits = [int(i) for i in tree.query(line, predicate='dwithin', distance=.15)
            if i in inside and line.hausdorff_distance(lines[i]) < .15]
    if len(hits) == 1:
        i = hits[0]
        assert i not in matched, (i, way.id)
        matched[i] = way.id
        if name:
            names[i] = name
        elif ref:
            refs[i] = ref
    elif name and kind in ('pedestrian', 'steps', 'path', 'rest_area', 'busway'):
        paths.append([name, kind, flat(line)])
    elif way.id == 175787699:
        # The unnamed tertiary road joins way 18994 at its southern survey boundary.
        part = line.intersection(center.buffer(radius, quad_segs=256))
        assert part.distance(lines[18994]) < .15
        extras.append([3, 0, flat(part)])
    elif way.id in (425725569, 982718483):
        # SH2 and NH43 have parallel carriageways already drawn as two-way roads.
        other = 2764 if way.id == 425725569 else 202
        assert center.buffer(radius, quad_segs=256).intersection(line).within(lines[other].buffer(24))
    elif kind not in ('path', 'footway', 'steps', 'pedestrian', 'busway', 'construction'):
        print('Review unmatched way', way.id, kind, name)

assert matched.keys() == inside, sorted(inside - matched.keys())
print(len(inside), 'matched,', len(names), 'named,', len(refs), 'reference only')
print(len(paths), 'map features,', len(extras), 'missing road sections')
if '--write' in sys.argv:
    data = {'surveyNames': names, 'routeRefs': refs, 'mapFeatures': paths, 'extraRoads': extras}
    with open('public/src/street-survey.mjs', 'w') as out:
        out.write('// © OpenStreetMap contributors, ODbL. Geofabrik Eastern Zone 2026-12-20.\n')
        for key, value in data.items():
            out.write('export const ' + key + ' = ' + json.dumps(value, ensure_ascii=False, sort_keys=True) + ';\n')
