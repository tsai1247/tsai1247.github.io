"""Generate the star chart data from d3-celestial (BSD-3-Clause).

Writes src/common/constellations.ts (all constellation figures) and
src/common/starfield.ts (naked-eye background stars).

Usage:
  python3 scripts/build-constellations.py                    # download data (needs curl)
  python3 scripts/build-constellations.py LINES NAMES STARS STARNAMES  # use local copies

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
# Named stars down to this magnitude are labelled in the constellation view.
NAMED_MAG = 2.0
# Traditional Chinese names as commonly used in Taiwan (the data set has simplified
# traditional-asterism names only). Stars missing here are not labelled.
STAR_NAMES_ZH = {
    'Sirius': '天狼星', 'Canopus': '老人星', 'Arcturus': '大角星', 'Rigil Kentaurus': '南門二',
    'Vega': '織女星', 'Capella': '五車二', 'Rigel': '參宿七', 'Procyon': '南河三',
    'Betelgeuse': '參宿四', 'Achernar': '水委一', 'Hadar': '馬腹一', 'Altair': '牛郎星',
    'Acrux': '十字架二', 'Aldebaran': '畢宿五', 'Spica': '角宿一', 'Antares': '心宿二',
    'Pollux': '北河三', 'Fomalhaut': '北落師門', 'Mimosa': '十字架三', 'Deneb': '天津四',
    'Regulus': '軒轅十四', 'Adhara': '弧矢七', 'Castor': '北河二', 'Gacrux': '十字架一',
    'Shaula': '尾宿八', 'Bellatrix': '參宿五', 'Elnath': '五車五', 'Miaplacidus': '南船五',
    'Alnilam': '參宿二', 'Alnair': '鶴一', 'Alnitak': '參宿一', 'Regor': '天社一',
    'Alioth': '玉衡', 'Mirfak': '天船三', 'Kaus Australis': '箕宿三', 'Dubhe': '天樞',
    'Wezen': '弧矢一', 'Alkaid': '搖光', 'Sargas': '尾宿五', 'Avior': '海石一',
    'Menkalinan': '五車三', 'Atria': '三角形三', 'Alhena': '井宿三', 'Alsephina': '天社三',
    'Peacock': '孔雀十一', 'Polaris': '北極星', 'Mirzam': '軍市一', 'Alphard': '星宿一',
}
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
                       f['properties']['mag'], parse_bv(f['properties'].get('bv')), str(f['id']))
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


def quote(text):
    """A TypeScript string literal (names may contain quotes)."""
    return json.dumps(text, ensure_ascii=False)


def star_label(star_names, star_id):
    """'Chinese|English|designation|constellation' for a catalog star; empty parts allowed."""
    info = star_names.get(star_id, {})
    en = info.get('name', '')
    return '|'.join([STAR_NAMES_ZH.get(en, ''), en, info.get('desig', ''), info.get('c', '')])


def figure(segs, catalog, star_names):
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
    labels = []
    for ra, dec in pts:
        match = catalog.nearest(ra % 360, dec)
        mag, bv = (match[2], match[3]) if match else (4.0, 0.6)
        sky.append((round(ra % 360, 3), round(dec, 3), round(mag, 2), round(bv, 2)))
        labels.append(star_label(star_names, match[4]) if match else '|||')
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
    return xy, sky, labels, sorted(edges)


def main():
    lines = {f['id']: f['geometry']['coordinates'] for f in load(1, 'constellations.lines.json')['features']}
    names = {f['id']: f['properties'] for f in load(2, 'constellations.json')['features']}
    star_features = load(3, 'stars.6.json')['features']
    catalog = Catalog(star_features)
    star_names = load(4, 'starnames.json')

    rows = []
    order = PICK + sorted(cid for cid in lines if cid not in PICK)
    for cid in order:
        xy, sky, labels, edges = figure(lines[cid], catalog, star_names)
        zh, en = names[cid]['zh'], names[cid]['name']
        stars = ', '.join(f'[{x}, {y}]' for x, y in xy)
        sky_s = ', '.join(f'[{ra}, {dec}, {mag}, {bv}]' for ra, dec, mag, bv in sky)
        ls = ', '.join(f'[{a}, {b}]' for a, b in edges)
        names_s = ', '.join(quote(n) for n in labels)
        rows.append(f"  {{ id: '{cid}', zh: '{zh}', en: '{en}', stars: [{stars}], sky: [{sky_s}], names: [{names_s}], lines: [{ls}] }},\n")
    with open(SRC / 'constellations.ts', 'w', encoding='utf-8') as f:
        f.write('// Generated by scripts/build-constellations.py from d3-celestial data\n'
                '// (BSD-3-Clause, github.com/ofrohn/d3-celestial). Do not edit by hand.\n\n'
                'export interface Constellation {\n'
                '  id: string\n  zh: string\n  en: string\n'
                '  /** Flat layout coordinates: east left / north up, median star spacing 1. */\n'
                '  stars: [number, number][]\n'
                '  /** Per star: right ascension (deg), declination (deg), magnitude, B-V colour index. */\n'
                '  sky: [number, number, number, number][]\n'
                '  /** Per star: "Chinese|English|designation|constellation" (parts may be empty). */\n'
                '  names: string[]\n'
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

        f.write('\n/** Per starfield star: "Chinese|English|designation|constellation". */\n'
                'export const starfieldNames = [\n')
        for s in field:
            f.write(f"  {quote(star_label(star_names, s[4]))},\n")
        f.write(']\n')

        named = []
        for feature in star_features:
            info = star_names.get(str(feature['id']), {})
            zh = STAR_NAMES_ZH.get(info.get('name', ''))
            if zh and feature['properties']['mag'] <= NAMED_MAG:
                ra, dec = feature['geometry']['coordinates']
                named.append((feature['properties']['mag'], round(ra % 360, 3), round(dec, 3), zh, info['name']))
        named.sort()
        f.write(f'\n/** Named stars to magnitude {NAMED_MAG}: [ra, dec, magnitude, Chinese name, English name]. */\n'
                'export const namedStars: [number, number, number, string, string][] = [\n')
        for mag, ra, dec, zh, en in named:
            f.write(f"  [{ra}, {dec}, {mag}, {quote(zh)}, {quote(en)}],\n")
        f.write(']\n')
    print(f'{len(order)} constellations, {len(field)} background stars, {len(named)} named stars')


if __name__ == '__main__':
    main()
