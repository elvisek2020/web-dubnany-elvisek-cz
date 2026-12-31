"""Akce z kalendáře města a KIC (dubnany.eu) -> site/akce.json pro doplněk dubnany_akce.

  .venv/bin/python dubnany/akce_mesto.py          # stáhne a zapíše site/akce.json (pouští deploy/akce_obnova.sh)
  .venv/bin/python dubnany/akce_mesto.py --ukaz   # jen vypíše, nic nezapíše

Se souhlasem města (31. 12. 2026): robots.txt webu jinak roboty kromě vyhledávačů zakazuje, proto bez souhlasu
provozovatele nástroj nepouštět. Jeden dotaz na seznam a jeden na každou novou nebo změněnou akci (kvůli místu),
s odstupem, výsledky v build/akce_mesto.json. Berou se jen fakta: název, čas, místo, krátký popis a odkaz.

Texty z webu jsou data: prohlížeč je vkládá přes textContent. Místo se převede na polohu podle MISTA (první shoda),
neznámé místo jde do seznamu bez značky v mapě. Ruční akce (assets/doplnky/dubnany_akce.json) mají přednost.
"""
import html
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
WEB = 'https://www.dubnany.eu'
API = WEB + '/api/services/app/ObjectOverview/GetEventsByDay'
OBJEKT = {'ObjectId': 1456381, 'ElementTypeOfObjectTypeBlockId': 140}   # stránka /kalendar-udalosti
UA = 'izomapa-akce/1.0 (+https://dubnany.elvisek.cz)'
CACHE = ROOT / 'build' / 'akce_mesto.json'
OUT = ROOT / 'site' / 'akce.json'
RUCNI = ROOT / 'assets' / 'doplnky' / 'dubnany_akce.json'
PRAHA = ZoneInfo('Europe/Prague')
DNI, NEJVIC, ODSTUP = 240, 60, 1.5

# klíčové slovo v místě konání (bez diakritiky) -> poloha; první shoda. Polohy jako v mista.json a assets/dominanty.json
MISTA = [
    ('prirodni areal', 48.91097, 17.09751), ('amfiteatr', 48.91097, 17.09751), ('kradlov', 48.911224, 17.104381),
    ('zelva', 48.910972, 17.098568), ('hodoninska 1680', 48.910972, 17.098568), ('sportcentrum', 48.910972, 17.098568),
    ('koupalist', 48.91528, 17.09446), ('stadion', 48.91176, 17.09957), ('sokolovn', 48.92082, 17.10148),
    ('kostel', 48.92255, 17.10902), ('farni', 48.92275, 17.10888), ('fara', 48.92275, 17.10888),
    ('zakladni skola', 48.910585, 17.099597), ('dubnansk[au] hor[au]', 48.92245, 17.037),
    ('informacni centrum', 48.921844, 17.104152), ('kic', 48.921844, 17.104152), ('knihovn', 48.921687, 17.103957),
    ('zus', 48.921848, 17.104179), ('umeleck', 48.921848, 17.104179), ('komenskeho 282', 48.921844, 17.104152),
    ('expozic', 48.921844, 17.104152), ('slovack', 48.921844, 17.104152),
    ('kulturni dum', 48.9179, 17.09544), ('kulturniho domu', 48.9179, 17.09544), ('kulturnim dome', 48.9179, 17.09544),
    ('kino', 48.9179, 17.09544), ('mestsky urad', 48.9179, 17.09544), ('namesti 15', 48.917655, 17.0955),
    ('mocidl', 48.915, 17.1032), ('jarohnevick', 48.92711, 17.0634), ('jarohnevic', 48.92408, 17.07374),
]
ZKRATKY = {'zus': 'ZUŠ', 'zs': 'ZŠ', 'ms': 'MŠ', 'kic': 'KIC', 'kd': 'KD', 'sdh': 'SDH', 'fk': 'FK', 'tj': 'TJ', 'dj': 'DJ'}
JMENA = ('dubňan', 'jarohněvic', 'josef', 'mikuláš', 'milotic', 'mutěnic', 'hodonín', 'ratíškovic', 'slováck')


def bez(s: str) -> str:
    return ' '.join(re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()).split())


def vety(s: str) -> str:
    """„TŘÍKRÁLOVÝ KONCERT ZUŠ DUBŇANY“ -> „Tříkrálový koncert ZUŠ Dubňany“; text, který není celý verzálkami, nechá být"""
    s = ' '.join(html.unescape(s or '').split())
    pismena = [c for c in s if c.isalpha()]
    if not pismena or sum(c.isupper() for c in pismena) < 0.8 * len(pismena): return s
    out = []
    for w in s.split(' '):
        m = re.match(r'^(\W*)(.*?)(\W*)$', w); jadro = m[2].lower(); z = ZKRATKY.get(bez(jadro))
        if z: jadro = z
        elif jadro.startswith(JMENA): jadro = jadro[:1].upper() + jadro[1:]
        out.append(m[1] + jadro + m[3])
    t = ' '.join(out)
    return re.sub(r'(^\W*|[.!?:]\s+|\s[-–]\s)(\w)', lambda m: m[1] + m[2].upper(), t)


def poloha(misto: str):
    t = bez(misto)
    return next(((la, lo) for k, la, lo in MISTA if re.search(r'\b' + k, t)), None)


def cas(den: str, hm: str | None) -> str:
    """„2027-01-07…“ a „18:00“ -> ISO s posunem podle letního času; bez času jen datum"""
    d = date.fromisoformat(den[:10])
    if not hm: return d.isoformat()
    h, m = map(int, hm.split(':'))
    return datetime(d.year, d.month, d.day, h, m, tzinfo=PRAHA).isoformat()


def rozbal(dny: list) -> list[dict]:
    """dny z API -> termíny; vícedenní akce (isMultiDay) jeden termín od prvního do posledního dne, zrušené ven"""
    out, otevrene = [], {}
    for den in sorted(dny, key=lambda q: q['date']):
        for e in den.get('events') or []:
            if e.get('IsCanceled') or e.get('isCanceled') or not e.get('name') or not str(e.get('v-viewUrl') or '').startswith('/'): continue
            i, d = e['v-id'], e.get('date') or den['date']
            if e.get('isMultiDay'):
                q = None if e.get('isStartDay') else otevrene.get(i)
                if q is None:
                    q = otevrene[i] = {'e': e, 'od': cas(d, e.get('fromTime') if e.get('isStartDay') else None), 'do': d[:10]}
                    out.append(q)
                q['do'] = cas(d, e.get('toTime') if e.get('isEndDay') else None)
            else:
                od, do = cas(d, e.get('fromTime')), cas(d, e['toTime']) if e.get('toTime') and e.get('fromTime') else None
                if do and do < od: do = cas((date.fromisoformat(d[:10]) + timedelta(1)).isoformat(), e['toTime'])   # přes půlnoc
                out.append({'e': e, 'od': od, 'do': do})
    return out


def misto_z_detailu(s: str) -> str:
    i = s.find('article-event__places')
    if i < 0: return ''
    m = re.search(r'org-adress__title[^>]*>(.*?)</h3>(?:\s*<address>(.*?)</address>)?', s[i:i + 6000], re.S)
    if not m: return ''
    cisty = lambda x: ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', x or '')).split())
    nazev, adresa = cisty(m[1]), cisty(m[2])
    adresa = '' if re.fullmatch(r'dubnany', bez(adresa)) else re.sub(r'[,\s]*DUB[ŇN]ANY$', '', adresa, flags=re.I)
    return ', '.join(vety(x) for x in (nazev, adresa) if len(x) > 2)


def stahni(url: str) -> str:
    r = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(r, timeout=30) as f:
        return f.read(3_000_000).decode('utf-8', 'replace')


def sestav(terminy: list[dict], mista: dict, rucni: list[dict]) -> list[dict]:
    """termíny + místa -> [{n, od, do?, cz?, m, lat?, lon?, url, p?}]; bez těch, které už jsou ručně (stejný den a podobný název)"""
    stejna = lambda a, b: a == b or (len(min(a, b, key=len)) > 5 and (a in b or b in a))
    rk = [(a['od'][:10], bez(a['nazev'])) for a in rucni]
    out = []
    for t in terminy:
        e = t['e']; n = vety(e['name'])[:120]
        if any(d == t['od'][:10] and stejna(bez(n), x) for d, x in rk): continue
        m = mista.get(str(e['v-id']), ''); ll = poloha(m)
        q = {'n': n, 'od': t['od'], 'm': m[:120] or 'místo upřesní pořadatel', 'url': WEB + urllib.parse.quote(e['v-viewUrl'], safe='/-_%')}
        if t.get('do'): q['do'] = t['do']
        if len(t['od']) == 10: q['cz'] = 0
        if ll: q['lat'], q['lon'] = ll
        p = vety(e.get('perex') or '')
        if p: q['p'] = p if len(p) <= 220 else p[:217].rsplit(' ', 1)[0] + '…'
        out.append(q)
    out.sort(key=lambda q: (q['od'], q['n']))
    return out


def main(ukaz: bool = False) -> None:
    dnes = datetime.now(PRAHA).date()
    par = {'From': f'{dnes}T00:00:00', 'To': f'{dnes + timedelta(DNI)}T23:59:59', **OBJEKT}
    d = json.loads(stahni(API + '?' + urllib.parse.urlencode(par)))
    dny = (d.get('result') or {}).get('items')
    if d.get('success') is False or not isinstance(dny, list): sys.exit('kalendář města vrátil neznámou odpověď, akce nechávám beze změny')
    terminy = rozbal(dny)
    cache = json.loads(CACHE.read_text(encoding='utf-8')) if CACHE.exists() else {}
    nove, novych = {}, 0
    for t in terminy:
        i, v = str(t['e']['v-id']), t['e'].get('v-versionId')
        if i in nove: continue
        if cache.get(i, {}).get('v') == v: nove[i] = cache[i]; continue
        if novych >= NEJVIC: print('POZOR: moc nových akcí, zbytek příště'); break
        novych += 1; time.sleep(ODSTUP)
        nove[i] = {'v': v, 'm': misto_z_detailu(stahni(WEB + urllib.parse.quote(t['e']['v-viewUrl'], safe='/-_%')))}
    rucni = json.loads(RUCNI.read_text(encoding='utf-8')).get('akce', []) if RUCNI.exists() else []
    akce = sestav(terminy, {k: q['m'] for k, q in nove.items()}, rucni)
    for a in akce:
        if ukaz or 'lat' not in a: print(('' if 'lat' in a else 'bez polohy: ') + f"{a['od']} {a.get('do', '')} | {a['n']} | {a['m']}")
    print(f'akce města a KIC: {len(akce)} termínů ({len(terminy)} v kalendáři, {novych} nově načtených stránek)')
    if ukaz: return
    CACHE.parent.mkdir(exist_ok=True); CACHE.write_text(json.dumps(nove, ensure_ascii=False), encoding='utf-8')
    tmp = OUT.with_suffix('.json.tmp')
    tmp.write_text(json.dumps({'vytvoreno': datetime.now(PRAHA).isoformat(timespec='seconds'), 'zdroj': WEB + '/kalendar-udalosti', 'akce': akce},
                              ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    tmp.replace(OUT)


if __name__ == '__main__':
    main('--ukaz' in sys.argv[1:])
