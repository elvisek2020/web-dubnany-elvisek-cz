"""Zastávky a nástupiště: přístřešky (prep.py), přichycení zastávek GTFS k bodům OSM (mhd.py)."""
import math, re


def pristresky(body, r=14.0):
    """body [(x, y, OSM shelter, …)] -> indexy bodů, kde stojí přístřešek. shelter=no přístřešek nemá; z bodů blíž než r m
    jen jeden a přednost má ten se shelter=yes (jinak první v pořadí dat)"""
    vzit = []
    for i in sorted(range(len(body)), key=lambda i: body[i][2] != 'yes'):
        x, y, s = body[i][:3]
        if s == 'no' or any(math.hypot(x - body[j][0], y - body[j][1]) < r for j in vzit): continue
        vzit.append(i)
    return sorted(vzit)


def nastupiste_pas(l, sirka=3.0):
    """nástupiště zakreslené jako čára (OSM railway=platform) -> pás s rovnými konci"""
    return l.buffer(sirka / 2, cap_style='flat')


_PREDLOZKY = {'u', 'v', 've', 'k', 'ke', 'na', 'nad', 'pod', 'za', 'před', 'od', 'do', 's', 'se', 'z', 'ze', 'a'}


def _slova(n):
    # předložky se nepočítají: „U školy“ a „U kostela“ by jinak měly polovinu slov společnou
    return [w for w in re.split(r'[\s,.\-]+', (n or '').lower()) if w and w not in _PREDLOZKY]


def podobnost(gtfs, osm):
    """podíl společných slov dvou názvů (i zkrácených: „aut.“ = „autobusové“, „hl.sil.“ = „hlavní silnice“),
    menší z obou směrů, ať jednoslovné „Lhota“ nesedí na každou zastávku „Lhota, …“"""
    a, b = _slova(gtfs), _slova(osm)
    pod = lambda a, b: sum(any(x.startswith(w) or w.startswith(x) for x in b) for w in a) / max(len(a), 1)
    return min(pod(a, b), pod(b, a))


def prichyt(sxy, jmena, osm, d=80.0, prah=0.65, blizko=15.0):
    """zastávky GTFS {id: (x, y)} přesune na bod OSM bus_stop [(název, x, y)] do d m s nejpodobnějším názvem
    (podobnost aspoň prah, pak nejbližší). Zastávka GTFS bývá v ose silnice nebo kus od stanovišť. Když už je některý
    podobný bod blíž než blizko m, zůstane: posun by jen přehodil uzel trasy na vedlejší ulici (road_route chytá uzly).
    Vrátí počet přesunutých."""
    n = 0
    for sid, (x, y) in sxy.items():
        kand = [(podobnost(jmena.get(sid), nm), -math.hypot(ox - x, oy - y), ox, oy) for nm, ox, oy in osm
                if abs(ox - x) < d and abs(oy - y) < d and math.hypot(ox - x, oy - y) <= d]
        kand = [k for k in kand if k[0] >= prah]
        if kand and min(-k[1] for k in kand) >= blizko:
            _, _, ox, oy = max(kand); sxy[sid] = (ox, oy); n += 1
    return n


def osm_zastavky(parquet):
    """body OSM bus_stop s názvem z Overture infrastructure -> [(název, x, y)] v souřadnicích mapy"""
    import pyarrow.parquet as pq, shapely
    from geo import to_local
    out = []
    for r in pq.read_table(parquet, columns=['class', 'names', 'geometry']).to_pylist():
        nm = (r['names'] or {}).get('primary')
        if r['class'] != 'bus_stop' or not nm: continue
        g = shapely.from_wkb(r['geometry'])
        if g.geom_type == 'Point': out.append((nm, *(float(v) for v in to_local(g.x, g.y))))
    return out


def na_okraj(x, y, l, w, strana=None, odstup=1.0):
    """bod (x, y) ve vozovce silnice l (osa, LineString) široké w m posune kolmo k ose na okraj vozovky + odstup m.
    strana: 1 vlevo, -1 vpravo od směru kreslení osy; None = strana, na které bod leží (na ose vpravo).
    Bod, který už je mimo vozovku, vrátí beze změny. Vrátí (x, y, posunuto)."""
    import shapely
    p = shapely.Point(x, y); d = l.project(p)
    a, b = l.interpolate(max(0.0, d - 1)), l.interpolate(min(l.length, d + 1))
    tx, ty = b.x - a.x, b.y - a.y; n = math.hypot(tx, ty)
    if n == 0: return x, y, False
    nx, ny = -ty / n, tx / n                                  # normála vlevo od směru osy
    q = l.interpolate(d); s = (x - q.x) * nx + (y - q.y) * ny
    cil = w / 2 + odstup
    if strana is None:
        if abs(s) >= w / 2: return x, y, False
        strana = 1 if s > 0.3 else -1
    elif s * strana >= w / 2: return x, y, False              # už stojí za okrajem na správné straně
    return q.x + nx * strana * cil, q.y + ny * strana * cil, True
