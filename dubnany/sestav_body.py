"""Návrh bodů pro vrstvu „Místa a podniky“ (doplněk dubnany_body): obchody, služby, jídlo, úřady, sport, firmy, spolky.

Zdroje poloh jen z whitelistu projektu: OpenStreetMap (Overpass, ODbL) a Overture Places (data*/places.parquet po čtvercích).
Bere jen body uvnitř obce Dubňany (Overture division_area). Návrh nic nepřepisuje: zapíše dubnany/body_navrh.json,
schválený seznam pak patří do assets/doplnky/dubnany_body.json.

  .venv/bin/python dubnany/sestav_body.py [--bez-osm]

Název, který vypadá jako jméno fyzické osoby (dvě slova s velkým písmenem, bez typu firmy), dostane "osoba": true
a ve výchozím stavu se do mapy nedává (GDPR).
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

import pyarrow.parquet as pq
import shapely

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'dubnany' / 'body_navrh.json'
CACHE = ROOT / 'build' / 'body_osm.json'
UA = 'izomapa-dubnany/1.0 (+https://dubnany.elvisek.cz)'

KATEGORIE = {
    'jidlo': 'Jídlo a pití', 'obchody': 'Obchody', 'sluzby': 'Služby', 'zdravi': 'Zdraví',
    'urady': 'Úřady a školy', 'sport': 'Sport a volný čas', 'kultura': 'Kultura', 'ubytovani': 'Ubytování',
    'vino': 'Víno a vinařství', 'firmy': 'Firmy a výroba', 'spolky': 'Spolky',
}
# OSM tag -> kategorie (první shoda vyhrává)
OSM = [
    (('craft', 'winery'), 'vino'), (('shop', 'wine'), 'vino'),
    (('amenity', ('restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'ice_cream', 'biergarten')), 'jidlo'),
    (('amenity', ('pharmacy', 'doctors', 'dentist', 'clinic', 'veterinary')), 'zdravi'), (('healthcare', None), 'zdravi'),
    (('amenity', ('townhall', 'police', 'fire_station', 'school', 'kindergarten', 'library', 'post_office', 'social_facility')), 'urady'),
    (('office', 'government'), 'urady'),
    (('amenity', ('community_centre', 'arts_centre', 'theatre', 'cinema')), 'kultura'), (('tourism', ('museum', 'gallery')), 'kultura'),
    (('tourism', ('hotel', 'guest_house', 'hostel', 'camp_site', 'apartment', 'motel')), 'ubytovani'),
    (('leisure', ('sports_centre', 'stadium', 'fitness_centre', 'swimming_pool', 'water_park', 'sports_hall')), 'sport'),
    (('club', None), 'spolky'), (('office', ('association', 'ngo')), 'spolky'),
    (('amenity', ('bank', 'fuel', 'car_wash', 'atm')), 'sluzby'), (('shop', ('hairdresser', 'beauty', 'car_repair', 'dry_cleaning', 'funeral_directors', 'travel_agency')), 'sluzby'),
    (('craft', None), 'sluzby'),
    (('shop', None), 'obchody'),
    (('office', None), 'firmy'), (('industrial', None), 'firmy'), (('man_made', 'works'), 'firmy'),
]
# Overture basic_category -> kategorie
OVT = {
    'bar': 'jidlo', 'restaurant': 'jidlo', 'casual_eatery': 'jidlo', 'fast_food_restaurant': 'jidlo', 'coffee_shop': 'jidlo', 'brewery': 'jidlo',
    'winery': 'vino', 'pharmacy_and_drug_store': 'zdravi', 'surgery': 'zdravi', 'reproductive_perinatal_and_womens_care': 'zdravi',
    'complementary_and_alternative_medicine': 'zdravi', 'government_office': 'urady', 'fire_station': 'urady', 'preschool': 'urady',
    'library': 'urady', 'specialty_school': 'urady', 'museum': 'kultura', 'music_venue': 'kultura', 'arts_and_entertainment': 'kultura',
    'hotel': 'ubytovani', 'gym': 'sport', 'sport_or_fitness_facility': 'sport', 'stadium_arena': 'sport', 'playground': 'sport',
    'civic_organization': 'spolky', 'manufacturer': 'firmy', 'supplier_or_distributor': 'firmy', 'corporate_or_business_office': 'firmy',
    'building_or_construction_service': 'firmy', 'storage_facility': 'firmy', 'farm': 'firmy', 'b2b_service': 'firmy',
    'b2b_office_and_professional_service': 'firmy', 'b2b_energy_and_utility_service': 'firmy',
    'home_service': 'sluzby', 'wellness_service': 'sluzby', 'personal_or_beauty_service': 'sluzby', 'professional_service': 'sluzby',
    'automotive_service': 'sluzby', 'printing_service': 'sluzby', 'real_estate_service': 'sluzby', 'shipping_or_delivery_service': 'sluzby',
    'event_or_party_service': 'sluzby', 'bank_or_credit_union': 'sluzby', 'gas_station': 'sluzby',
}
FIRMA = re.compile(r'\b(s\.?\s?r\.?\s?o|a\.?\s?s|spol|v\.?\s?o\.?\s?s|z\.?\s?s|o\.?\s?p\.?\s?s|družstvo|centrum|studio|salon|servis|'
                   r'restaurace|kavárna|pivnice|hospoda|obchod|potraviny|vinařství|sklep|pekárna|lékárna|klub|spolek|škola|úřad|pošta)\b', re.I)
TITUL = re.compile(r'\b(Ing|Mgr|MUDr|MDDr|MVDr|Bc|JUDr|PhDr|RNDr)\.', re.I)
JMENA = set('''jan jiri petr josef pavel martin tomas jaroslav miroslav zdenek vaclav michal frantisek jakub milan karel lukas david
ondrej vladimir ladislav roman stanislav marek radek daniel antonin vojtech filip adam libor dominik matej patrik rostislav jozef
ales igor vit robert zbynek oldrich bohumil marie jana eva hana anna lenka katerina lucie vera alena petra veronika martina jaroslava
tereza michaela jitka helena ludmila zdenka ivana monika zuzana marcela dana barbora kristyna irena olga darja erika jarka blanka
renata simona andrea gabriela pavla radka sarka marta iveta milena ilona'''.split())
SLOVO = re.compile(r'[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]+')


def norm(s: str) -> str:
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'\b(s ?r ?o|a ?s|spol|v ?o ?s)\b', ' ', re.sub(r'[^a-z0-9]+', ' ', s)).strip()


def podobne(a: str, b: str) -> bool:
    a, b = norm(a), norm(b)
    if not a or not b: return False
    if a == b or a in b or b in a: return True
    wa, wb = set(a.split()), set(b.split())
    return len(wa & wb) / max(1, min(len(wa), len(wb))) >= 0.6


def osoba(nazev: str) -> bool:
    """v názvu je jméno a příjmení fyzické osoby (křestní jméno ze seznamu + slovo s velkým písmenem) nebo titul"""
    w = SLOVO.findall(nazev)
    return bool(TITUL.search(nazev)) or any(norm(a) in JMENA and b[0].isupper() for a, b in zip(w, w[1:]))


def kategorie_osm(tags: dict) -> str | None:
    for (k, v), kat in OSM:
        if k not in tags: continue
        if v is None or tags[k] == v or (isinstance(v, tuple) and tags[k] in v): return kat
    return None


def obec_dubnany():
    for r in pq.read_table(ROOT / 'data_all' / 'division_area.parquet').to_pylist():
        if (r.get('names') or {}).get('primary') == 'Dubňany' and r.get('subtype') == 'localadmin':
            return shapely.from_wkb(r['geometry'])
    raise SystemExit('hranice obce Dubňany v data_all/division_area.parquet chybí')


def osm_body(obec, bez_osm=False) -> list[dict]:
    if CACHE.exists(): return json.loads(CACHE.read_text(encoding='utf-8'))
    if bez_osm: return []
    x0, y0, x1, y1 = obec.bounds
    q = (f'[out:json][timeout:60];(nwr["name"]["amenity"]({y0},{x0},{y1},{x1});nwr["name"]["shop"]({y0},{x0},{y1},{x1});'
         f'nwr["name"]["office"]({y0},{x0},{y1},{x1});nwr["name"]["craft"]({y0},{x0},{y1},{x1});nwr["name"]["tourism"]({y0},{x0},{y1},{x1});'
         f'nwr["name"]["leisure"~"sports_centre|stadium|fitness_centre|swimming_pool|water_park|sports_hall"]({y0},{x0},{y1},{x1});'
         f'nwr["name"]["healthcare"]({y0},{x0},{y1},{x1});nwr["name"]["club"]({y0},{x0},{y1},{x1}););out center tags;')
    for pokus in range(3):
        try:
            req = urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': UA})
            el = json.loads(urllib.request.urlopen(req, timeout=90).read())['elements']; break
        except Exception as e:
            print('Overpass:', e, '– zkusím znovu'); time.sleep(20 * (pokus + 1))
    else:
        raise SystemExit('Overpass neodpovídá, zkus později nebo --bez-osm')
    out = []
    for e in el:
        lat, lon = (e['lat'], e['lon']) if 'lat' in e else (e['center']['lat'], e['center']['lon'])
        out.append({'typ': e['type'], 'id': e['id'], 'lat': lat, 'lon': lon, 'tags': e.get('tags', {})})
    CACHE.parent.mkdir(parents=True, exist_ok=True); CACHE.write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--bez-osm', action='store_true'); a = ap.parse_args()
    obec = obec_dubnany(); uvnitr = lambda lat, lon: obec.contains(shapely.Point(lon, lat))
    body = []
    for e in osm_body(obec, a.bez_osm):
        t = e['tags']; kat = kategorie_osm(t)
        if not kat or not uvnitr(e['lat'], e['lon']): continue
        adr = ' '.join(x for x in (t.get('addr:street') or t.get('addr:place'), t.get('addr:housenumber') or t.get('addr:conscriptionnumber')) if x)
        web = t.get('website') or t.get('contact:website')
        body.append({'nazev': t['name'], 'kategorie': kat, 'lat': round(e['lat'], 6), 'lon': round(e['lon'], 6), 'adresa': adr or None,
                     'web': web if web and re.match(r'https?://', web) else None, 'oteviraci': t.get('opening_hours'),
                     'zdroj_polohy': f'OSM {e["typ"]} {e["id"]}', 'zdroje': ['OSM'], 'osm_typ': next((f'{k}={t[k]}' for k in ('amenity', 'shop', 'office', 'craft', 'tourism', 'leisure', 'healthcare', 'club') if k in t), None)})
    seen = set()
    for r in (r for f in sorted(ROOT.glob('data*/places.parquet')) for r in pq.read_table(f).to_pylist()):   # Overture Places po čtvercích
        if r['id'] in seen: continue
        seen.add(r['id'])
        g = shapely.from_wkb(r['geometry']); nm = (r.get('names') or {}).get('primary')
        kat = OVT.get(r.get('basic_category') or '') or ('obchody' if (r.get('basic_category') or '').endswith('_store') else None)
        if not nm or not kat or not uvnitr(g.y, g.x) or float(r.get('confidence') or 0) < 0.5 or r.get('operating_status') not in (None, 'open'): continue
        dup = next((b for b in body if podobne(b['nazev'], nm) and math.hypot((b['lat'] - g.y) * 111200, (b['lon'] - g.x) * 73190) < 150), None)
        if dup:
            dup['zdroje'].append('Overture'); dup['web'] = dup['web'] or next((w for w in (r.get('websites') or []) if re.match(r'https?://', w)), None)
            continue
        adr = next((x.get('freeform') for x in (r.get('addresses') or []) if x.get('freeform')), None)
        body.append({'nazev': nm, 'kategorie': kat, 'lat': round(g.y, 6), 'lon': round(g.x, 6), 'adresa': adr, 'oteviraci': None,
                     'web': next((w for w in (r.get('websites') or []) if re.match(r'https?://', w)), None),
                     'zdroj_polohy': f'Overture Places {r["id"]} ({", ".join(s.get("dataset", "") for s in (r.get("sources") or []))})',
                     'zdroje': ['Overture'], 'overture_kat': r.get('basic_category'), 'jistota': round(float(r.get('confidence') or 0), 2)})
    MIMO = re.compile(r'\b(Hodonín|Milotice|Žatčany|Ratíškovice|Mutěnice|Bojanovice|Horní valy|Dědina)\b')
    for b in body:
        if b.get('adresa') and MIMO.search(b['adresa']): b['mimo'] = True
    # duplicity: stejný druh, podobný název, do 60 m -> jeden bod (zdroje se sečtou)
    out = []
    for b in body:
        d = next((o for o in out if o['kategorie'] == b['kategorie'] and podobne(o['nazev'], b['nazev']) and math.hypot((o['lat'] - b['lat']) * 111200, (o['lon'] - b['lon']) * 73190) < 60), None)
        if d: d['zdroje'] = sorted(set(d['zdroje'] + b['zdroje'])); d['adresa'] = d.get('adresa') or b.get('adresa'); d['web'] = d.get('web') or b.get('web')
        else: out.append(b)
    body = out
    for b in body: b['zdroje'] = sorted(set(b['zdroje']))
    # místa s příběhem (mista.json) do 60 m s podobným názvem: bod odkáže na příběh
    mista = json.loads((ROOT / 'mista.json').read_text(encoding='utf-8'))
    for b in body:
        m = next((m for m in mista if math.hypot((m['lat'] - b['lat']) * 111200, (m['lon'] - b['lon']) * 73190) < 60 and (podobne(m['nazev'], b['nazev']) or any(w in norm(m['nazev']).split() for w in norm(b['nazev']).split() if len(w) > 5))), None)
        if m: b['pribeh'] = m['nazev']
    # stálá ID (dubnany/body_id.json: zdroj_polohy -> b…), ať čísla ze stránky ke schválení platí i po opravách
    IDF = ROOT / 'dubnany' / 'body_id.json'
    ids = json.loads(IDF.read_text(encoding='utf-8')) if IDF.exists() else {}
    n = max([int(v[1:]) for v in ids.values()] or [0])
    for b in sorted(body, key=lambda b: (list(KATEGORIE).index(b['kategorie']), norm(b['nazev']))):
        if b['zdroj_polohy'] not in ids: n += 1; ids[b['zdroj_polohy']] = f'b{n:03d}'
        b['id'] = ids[b['zdroj_polohy']]
        if osoba(b['nazev']): b['osoba'] = True
    IDF.write_text(json.dumps(ids, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    # ruční opravy uživatele (dubnany/body_upravy.json): upravit, vynechat, přidat
    U = json.loads((ROOT / 'dubnany' / 'body_upravy.json').read_text(encoding='utf-8')) if (ROOT / 'dubnany' / 'body_upravy.json').exists() else {}
    body = [b for b in body if b['zdroj_polohy'] not in U.get('vynechat', {})]
    for b in body:
        for k, v in U.get('upravit', {}).get(b['zdroj_polohy'], {}).items():
            if not k.startswith('_'): b[k] = v
    for x in U.get('pridat', []):
        n += 1; body.append({'zdroje': ['uživatel'], 'id': x.get('id') or f'b{n:03d}', **x})
    body.sort(key=lambda b: b['id'])
    OUT.write_text(json.dumps({'kategorie': KATEGORIE, 'body': body}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    from collections import Counter
    print('bodů', len(body), dict(Counter(b['kategorie'] for b in body)), 'jako osoba', sum(1 for b in body if b.get('osoba')))


if __name__ == '__main__':
    sys.exit(main())
