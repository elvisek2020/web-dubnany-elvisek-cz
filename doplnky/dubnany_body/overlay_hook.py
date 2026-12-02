"""Doplněk dubnany_body: body z assets/doplnky/dubnany_body.json (generuje dubnany/body_do_mapy.py) v pixelech mapy."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

DATA = Path('assets/doplnky/dubnany_body.json')
URL = re.compile(r'https?://', re.I)


def body(raw: list[Any], kat: dict, project_xy) -> list[dict[str, Any]]:
    """[{id, n, k, lat, lon, a?, w?, o?, p?, i?}] -> [{…, xy}]; vynechá neúplné, neznámý druh a odkaz jiný než http(s)"""
    out = []
    for b in raw:
        if not isinstance(b, dict) or not b.get('n') or b.get('k') not in kat or 'lat' not in b or 'lon' not in b:
            continue
        x, y = project_xy(float(b['lat']), float(b['lon']))[:2]
        q = {'id': str(b.get('id', '')), 'n': str(b['n']), 'k': b['k'], 'xy': [round(float(x), 1), round(float(y), 1)],
             'lat': round(float(b['lat']), 6), 'lon': round(float(b['lon']), 6)}
        for k in ('a', 'o', 'p'):
            if b.get(k): q[k] = str(b[k])
        if b.get('i') and len(str(b['i'])) <= 4: q['i'] = str(b['i'])    # vlastní ikona bodu (jinak ikona druhu)
        if b.get('w') and URL.match(str(b['w'])): q['w'] = str(b['w'])
        out.append(q)
    return out


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    if not DATA.is_file():
        return False
    d = json.loads(DATA.read_text(encoding='utf-8'))
    kat = {k: {'n': str(v.get('nazev', k)), 'i': str(v.get('ikona', '•')), 'c': str(v.get('barva', '#888'))} for k, v in (d.get('kategorie') or {}).items()}
    b = body(d.get('body') or [], kat, ctx['project_xy'])
    return {'kat': kat, 'body': b} if b else False
