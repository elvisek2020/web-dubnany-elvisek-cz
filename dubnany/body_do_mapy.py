"""Data vrstvy „Místa a podniky“ (doplněk dubnany_body): návrh (dubnany/body_navrh.json) + volby uživatele
(dubnany/body_rozhodnuti.json, ze stránky ke schválení) -> assets/doplnky/dubnany_body.json.

  .venv/bin/python dubnany/body_do_mapy.py jidlo [obchody …]   # jen vyjmenované druhy (postupné schvalování)

Do mapy jde bod se stavem „mapa“ (výchozí podle návrhu: bez jména osoby a adresy mimo obec). Odkaz na web jen http(s)
a ne na prodej vstupenek akcí (smsticket), ten k podniku nepatří.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STYL = {'jidlo': ('🍽', '#e27a5c'), 'obchody': ('🛒', '#4a9be0'), 'sluzby': ('🔧', '#9b7bd4'), 'zdravi': ('✚', '#d9534f'),
        'urady': ('🏛', '#6c7a89'), 'sport': ('⚽', '#4fae74'), 'kultura': ('🎭', '#c58b2a'), 'ubytovani': ('🛏', '#3a8f8f'),
        'vino': ('🍷', '#8e2c48'), 'firmy': ('🏭', '#7d6b55'), 'spolky': ('🤝', '#5a8f3a')}


# ikona podle druhu provozovny (název nebo typ z OSM), jinak ikona kategorie
IKONY = [(r'čerpací stanice|amenity=fuel', '⛽'), (r'bankomat|amenity=atm', '🏧'), (r'penguin box|balíkovna', '📦'), (r'pošta|post_office', '✉'),
         (r'kadeřn|salon krásy|barber|hairdresser', '✂'), (r'informační centrum', 'ℹ'), (r'pivovar|brewery', '🍺'),
         (r'lékárn|pharmacy', '💊'), (r'mateřsk|základní škola|umělecká škola|kindergarten|amenity=school', '🏫'),
         (r'knihovn|library', '📚'), (r'hasič|fire_station', '🚒'), (r'policie|amenity=police', '🚓'),
         (r'koupališt|bazén|swimming', '🏊'), (r'kemp|camp', '⛺')]


def ikona(b):
    if b.get('kategorie') in ('jidlo', 'obchody'): return None   # restaurace Na Koupališti není koupaliště
    t = f"{b.get('nazev', '')} {b.get('osm_typ') or ''}".lower()
    return next((i for vzor, i in IKONY if re.search(vzor, t)), None)


def main(druhy):
    n = json.loads((ROOT / 'dubnany' / 'body_navrh.json').read_text(encoding='utf-8'))
    r = json.loads((ROOT / 'dubnany' / 'body_rozhodnuti.json').read_text(encoding='utf-8'))
    R = r.get('rozhodnuti', {})
    body = []
    for b in n['body']:
        if b['kategorie'] not in druhy: continue
        x = R.get(b['id'], {})
        stav = x.get('stav') or ('ven' if b.get('osoba') or b.get('mimo') else 'mapa')
        if stav != 'mapa': continue
        web = b.get('web') if re.match(r'https?://', b.get('web') or '') and 'smsticket' not in (b.get('web') or '') else None
        q = {'id': b['id'], 'n': x.get('nazev') or b['nazev'], 'k': b['kategorie'], 'lat': b['lat'], 'lon': b['lon']}
        for k, v in (('a', b.get('adresa')), ('w', web), ('o', b.get('oteviraci')), ('p', b.get('pribeh')), ('i', ikona(b))):
            if v: q[k] = v
        body.append(q)
    for x in r.get('nove', []):
        if x.get('kategorie') in druhy and x.get('lat'): body.append({'id': x['id'], 'n': x['nazev'], 'k': x['kategorie'], 'lat': x['lat'], 'lon': x['lon'], **({'a': x['adresa']} if x.get('adresa') else {})})
    kat = {k: {'nazev': n['kategorie'][k], 'ikona': STYL[k][0], 'barva': STYL[k][1]} for k in n['kategorie'] if k in druhy}
    out = ROOT / 'assets' / 'doplnky' / 'dubnany_body.json'
    out.write_text(json.dumps({'_info': 'Vrstva Místa a podniky: generuje dubnany/body_do_mapy.py z návrhu a voleb uživatele, ručně neupravovat.',
                               'licence': 'polohy © přispěvatelé OpenStreetMap (ODbL) a Overture Maps', 'kategorie': kat, 'body': body},
                              ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('bodů', len(body), 'druhy', ', '.join(kat))


if __name__ == '__main__':
    main(sys.argv[1:] or ['jidlo'])
