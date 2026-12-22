"""Generate the star chart data from d3-celestial (BSD-3-Clause).

Writes src/common/constellations.ts (all constellation figures) and
src/common/starfield.ts (naked-eye background stars).

Usage:
  python3 scripts/build-constellations.py                    # download data (needs curl)
  python3 scripts/build-constellations.py LINES NAMES STARS  # use local copies

Edit PICK to change which constellations profile branches may use (order =
preference when sky.ts picks one for a branch).
"""
import json
import math
import subprocess
import sys
from pathlib import Path

DATA_URL = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/'
SRC = Path(__file__).resolve().parent.parent / 'src/common'

# Ordered by how recognisable the constellation is. UMi is left out: Polaris holds the avatar.
PICK = ('Ori UMa Cas Cyg Sco Leo Lyr Cru Gem Tau Her Peg CrB Del Aql Boo Sgr '
        'Tri Ari Cnc Vir Cap Aqr Lib Cep Dra Aur Per CMa Crv Sge Lep And Psc').split()
# Background stars down to this magnitude (about what the eye sees under a dark sky).
STARFIELD_MAG = 5.2
# A figure vertex takes the magnitude of the catalog star within this many degrees.
MATCH_DEG = 0.25


def load(arg_index, filename):
    if len(sys.argv) > arg_index:
        with open(sys.argv[arg_index], encoding='utf-8') as f:
            return json.load(f)
    # curl instead of urllib: some Python installs ship without CA certificates.
    return json.loads(subprocess.run(['curl', '-fsSL', DATA_URL + filename],
                                     check=True, capture_output=True).stdout)


def unit(ra, dec):
    a, d = math.radians(ra), math.radians(dec)
    return (math.cos(d) * math.cos(a), math.cos(d) * math.sin(a), math.sin(d))


def parse_bv(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.6


class Catalog:
    """Stars bucketed by declination for nearest-star lookups."""

    def __init__(self, features):
        self.stars = [(f['geometry']['coordinates'][0] % 360, f['geometry']['coordinates'][1],
                       f['properties']['mag'], parse_bv(f['properties'].get('bv')))
                      for f in features]
        self.buckets = {}
        for s in self.stars:
            self.buckets.setdefault(int(s[1] + 90), []).append(s)

    def nearest(self, ra, dec):
        u = unit(ra, dec)
        best, best_cos = None, math.cos(math.radians(MATCH_DEG))
        for b in (int(dec + 90) - 1, int(dec + 90), int(dec + 90) + 1):
            for s in self.buckets.get(b, []):
                c = sum(p * q for p, q in zip(u, unit(s[0], s[1])))
                if c > best_cos:
                    best, best_cos = s, c
        return best


def figure(segs, catalog):
    pts, idx, edges = [], {}, set()
    for seg in segs:
        prev = None
        for p in seg:
            k = (round(p[0], 2), round(p[1], 2))
            if k not in idx:
                idx[k] = len(pts)
                pts.append(p)
            i = idx[k]
            if prev is not None and prev != i:
                edges.add((min(prev, i), max(prev, i)))
            prev = i
    sky = []
    for ra, dec in pts:
        match = catalog.nearest(ra % 360, dec)
        mag, bv = (match[2], match[3]) if match else (4.0, 0.6)
        sky.append((round(ra % 360, 3), round(dec, 3), round(mag, 2), round(bv, 2)))
    # Flat layout coordinates (for picking stars): gnomonic projection about the figure's
    # centre, east left / north up, scaled so the median nearest-neighbour distance is 1.
    ra0 = pts[0][0]
    ras = [((p[0] - ra0 + 180) % 360) - 180 + ra0 for p in pts]
    decs = [p[1] for p in pts]
    rac, decc = sum(ras) / len(ras), sum(decs) / len(decs)
    xy = []
    for ra, dec in zip(ras, decs):
        a, d, a0, d0 = map(math.radians, (ra, dec, rac, decc))
        c = math.sin(d0) * math.sin(d) + math.cos(d0) * math.cos(d) * math.cos(a - a0)
        x = math.cos(d) * math.sin(a - a0) / c
        y = (math.cos(d0) * math.sin(d) - math.sin(d0) * math.cos(d) * math.cos(a - a0)) / c
        xy.append((-x, -y))
    nn = sorted(min(math.dist(p, q) for j, q in enumerate(xy) if j != i) for i, p in enumerate(xy))
    scale = nn[len(nn) // 2] or 1
    xy = [(round(x / scale, 3), round(y / scale, 3)) for x, y in xy]
    return xy, sky, sorted(edges)


def main():
    lines = {f['id']: f['geometry']['coordinates'] for f in load(1, 'constellations.lines.json')['features']}
    names = {f['id']: f['properties'] for f in load(2, 'constellations.json')['features']}
    catalog = Catalog(load(3, 'stars.6.json')['features'])

    rows = []
    order = PICK + sorted(cid for cid in lines if cid not in PICK)
    for cid in order:
        xy, sky, edges = figure(lines[cid], catalog)
        zh, en = names[cid]['zh'], names[cid]['name']
        stars = ', '.join(f'[{x}, {y}]' for x, y in xy)
        sky_s = ', '.join(f'[{ra}, {dec}, {mag}, {bv}]' for ra, dec, mag, bv in sky)
        ls = ', '.join(f'[{a}, {b}]' for a, b in edges)
        rows.append(f"  {{ id: '{cid}', zh: '{zh}', en: '{en}', stars: [{stars}], sky: [{sky_s}], lines: [{ls}] }},\n")
    with open(SRC / 'constellations.ts', 'w', encoding='utf-8') as f:
        f.write('// Generated by scripts/build-constellations.py from d3-celestial data\n'
                '// (BSD-3-Clause, github.com/ofrohn/d3-celestial). Do not edit by hand.\n\n'
                'export interface Constellation {\n'
                '  id: string\n  zh: string\n  en: string\n'
                '  /** Flat layout coordinates: east left / north up, median star spacing 1. */\n'
                '  stars: [number, number][]\n'
                '  /** Per star: right ascension (deg), declination (deg), magnitude, B-V colour index. */\n'
                '  sky: [number, number, number, number][]\n'
                '  lines: [number, number][]\n}\n\n'
                f'/** The first {len(PICK)} may be used for profile branches, in order of preference. */\n'
                f'export const PICKABLE = {len(PICK)}\n\n'
                'export const constellations: Constellation[] = [\n')
        f.writelines(rows)
        f.write(']\n')

    field = sorted((s for s in catalog.stars if s[2] <= STARFIELD_MAG), key=lambda s: s[2])
    with open(SRC / 'starfield.ts', 'w', encoding='utf-8') as f:
        f.write('// Generated by scripts/build-constellations.py from d3-celestial stars.6.json\n'
                '// (BSD-3-Clause, github.com/ofrohn/d3-celestial). Do not edit by hand.\n\n'
                f'/** Stars to magnitude {STARFIELD_MAG}, brightest first, flattened as\n'
                ' *  [ra (deg), dec (deg), magnitude, B-V, ...]. */\n'
                'export const starfield = [\n')
        for s in field:
            f.write(f'  {round(s[0], 3)}, {round(s[1], 3)}, {round(s[2], 2)}, {round(s[3], 2)},\n')
        f.write(']\n')
    print(f'{len(order)} constellations, {len(field)} background stars')


if __name__ == '__main__':
    main()
