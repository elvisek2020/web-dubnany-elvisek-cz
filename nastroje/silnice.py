"""Šířky silnic (prep.py: vozovka v terénu, mosty; mhd.py: zastávky mimo vozovku)."""

RW = {'motorway': 18, 'trunk': 12, 'primary': 10, 'secondary': 9, 'tertiary': 8, 'residential': 6, 'unclassified': 6,
      'living_street': 5, 'service': 3.6, 'pedestrian': 4, 'track': 3, 'footway': 1.8, 'path': 1.6,
      'cycleway': 2, 'steps': 2, 'bridleway': 1.6, 'unknown': 3}
DRIVE = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service'}


def rwidth(r):
    """šířka silnice: RW je obousměrná; jednosměrný pás dvoupásové silnice ~60 %, sjezd (link) jeden pruh 5 m"""
    w = RW.get(r['class'], 3)
    if r['class'] not in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'): return w
    if str(r.get('subclass')) == 'link': return min(w, 5.0)
    acc = r.get('access_restrictions')
    oneway = acc is not None and not isinstance(acc, float) and any(
        a.get('access_type') == 'denied' and (a.get('when') or {}).get('heading') == 'backward' and a.get('between') is None for a in acc)
    return round(w * 0.6, 1) if oneway else w
